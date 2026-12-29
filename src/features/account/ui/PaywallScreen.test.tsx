import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { EntitlementsView, SubscriptionView } from '@contracts/queries/get-entitlements.query';

import type { PurchaseOutcome, RestoreOutcome, StoreOffer } from '@/core/billing/store';

import { CONFIRMATION_TIMEOUT_MS } from '../queries/use-purchase';
import { PaywallScreen } from './PaywallScreen';

const mockBack = jest.fn();
const mockApiGet = jest.fn<Promise<EntitlementsView>, [string]>();
const mockOffer = jest.fn<Promise<StoreOffer | null>, [string]>();
const mockPurchase = jest.fn<Promise<PurchaseOutcome>, [string, unknown]>();
const mockRestore = jest.fn<Promise<RestoreOutcome>, [string]>();
const mockRefresh = jest.fn(async (_userId: string) => undefined);
const mockManage = jest.fn(async (_store: string) => undefined);
let mockOnline = true;
let mockLargeText = false;
let mockConfigured = false;

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: mockBack, replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));
jest.mock('@/hooks/use-large-text', () => ({ useLargeText: () => mockLargeText }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'u1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
jest.mock('@/core/billing/store-config', () => ({ isStoreConfigured: () => mockConfigured }));
jest.mock('@/core/billing/store', () => ({
  loadStoreOffer: (userId: string) => mockOffer(userId),
  purchasePlan: (userId: string, pack: unknown) => mockPurchase(userId, pack),
  restorePurchases: (userId: string) => mockRestore(userId),
}));
jest.mock('@/core/billing/subscription', () => ({
  requestEntitlementsRefresh: (userId: string) => mockRefresh(userId),
  openSubscriptionManagement: (store: string) => mockManage(store),
}));

const free: EntitlementsView = { plan: 'FREE', essayQuota: null, subscription: null, asOf: '' };
const subscription: SubscriptionView = {
  store: 'PLAY_STORE',
  period: 'ANNUAL',
  willRenew: true,
  periodEndsAt: '2027-12-28T12:00:00Z',
  billingIssue: false,
};
const premium: EntitlementsView = {
  plan: 'PREMIUM',
  essayQuota: { limit: 5, used: 0, resetsAt: '2027-01-01T03:00:00Z' },
  subscription,
  asOf: '',
};
const storeOffer = {
  prices: { monthly: { amount: 39.9, label: 'R$ 39,90' }, annual: { amount: 399.9, label: 'R$ 399,90' } },
  packages: { monthly: { identifier: 'mensal' }, annual: { identifier: 'anual' } },
  annualPerMonth: 'R$ 33,32',
  currency: 'BRL',
} as unknown as StoreOffer;

let client: QueryClient;

async function renderScreen() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <PaywallScreen />
    </QueryClientProvider>,
  );
}

const subscribe = () => screen.getByRole('button', { name: 'Assinar agora' });

describe('PaywallScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOnline = true;
    mockLargeText = false;
    mockConfigured = false;
    mockApiGet.mockResolvedValue(free);
    mockOffer.mockResolvedValue(storeOffer);
    mockPurchase.mockResolvedValue('purchased');
  });

  afterEach(async () => {
    await screen.unmount();
    client.clear();
    jest.useRealTimers();
  });

  it('sem chave, mostra os preços de referência e a assinatura desativada, sem falar com a loja', async () => {
    await renderScreen();

    expect(await screen.findByText('R$ 39,99/mês')).toBeOnTheScreen();
    expect(subscribe()).toBeDisabled();
    expect(screen.getByText('A assinatura ainda não está disponível.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Restaurar compras' })).not.toBeOnTheScreen();
    expect(mockOffer).not.toHaveBeenCalled();
  });

  it('no anual destaca o total do ano, com o equivalente por mês e o desconto', async () => {
    await renderScreen();
    await screen.findByText('R$ 39,99/mês');

    expect(screen.getByText('-15%')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: /^Anual/ }));

    expect(screen.getByText('R$ 407,90/ano')).toBeOnTheScreen();
    expect(screen.getByText('Equivale a R$ 33,99 por mês: economia de R$ 71,98 por ano.')).toBeOnTheScreen();
    expect(screen.getByText('Renova automaticamente todo ano, até você cancelar.')).toBeOnTheScreen();
  });

  it('lista só o que o Premium entrega hoje', async () => {
    await renderScreen();

    expect(screen.getByText(/^5 correções por mês em temas do Enem/)).toBeOnTheScreen();
    expect(screen.getByText('Evolução das notas')).toBeOnTheScreen();
    expect(screen.queryByText(/ilimitad|anúncio|\bXP\b|sequência|badge|trilha|revisão humana|corretor/i)).not.toBeOnTheScreen();
  });

  it('com a loja, mostra os preços dela, compra o plano escolhido e espera o servidor', async () => {
    mockConfigured = true;
    await renderScreen();
    await screen.findByText('R$ 39,90/mês');
    await fireEvent.press(screen.getByRole('tab', { name: /^Anual/ }));
    expect(screen.getByText('R$ 399,90/ano')).toBeOnTheScreen();

    mockApiGet.mockResolvedValue(premium);
    await fireEvent.press(subscribe());

    expect(mockPurchase).toHaveBeenCalledWith('u1', { identifier: 'anual' });
    expect(mockRefresh).toHaveBeenCalledWith('u1');
    expect(await screen.findByText('Tudo certo: o Premium está ativo.', {}, { timeout: 8000 })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Concluir' }));
    expect(mockBack).toHaveBeenCalled();
  });

  it('se a confirmação demora, avisa que a liberação continua em segundo plano', async () => {
    jest.useFakeTimers();
    mockConfigured = true;
    await renderScreen();
    await screen.findByText('R$ 39,90/mês');

    await fireEvent.press(subscribe());
    expect(screen.getByText('Confirmando sua assinatura…')).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(CONFIRMATION_TIMEOUT_MS);
    });

    expect(screen.getByText(/A liberação continua em segundo plano/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Assinar agora' })).not.toBeOnTheScreen();
  });

  it('compra cancelada não diz nada, e a recusada explica', async () => {
    mockConfigured = true;
    mockPurchase.mockResolvedValueOnce('cancelled').mockResolvedValueOnce('other-account');
    await renderScreen();
    await screen.findByText('R$ 39,90/mês');

    await fireEvent.press(subscribe());
    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
    expect(mockRefresh).not.toHaveBeenCalled();

    await fireEvent.press(subscribe());
    expect(screen.getByText(/é de outra conta do app/)).toBeOnTheScreen();
  });

  it('restaurar sem assinatura orienta a entrar com o outro login', async () => {
    mockConfigured = true;
    mockRestore.mockResolvedValue('nothing');
    await renderScreen();
    await screen.findByText('R$ 39,90/mês');

    await fireEvent.press(screen.getByRole('button', { name: 'Restaurar compras' }));

    expect(screen.getByText(/Se você assinou com outro login/)).toBeOnTheScreen();
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('a loja sem resposta deixa a assinatura desativada e oferece tentar de novo', async () => {
    mockConfigured = true;
    mockOffer.mockResolvedValue(null);
    await renderScreen();

    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toBeOnTheScreen();
    expect(subscribe()).toBeDisabled();
    expect(screen.queryByText(/R\$/)).not.toBeOnTheScreen();
  });

  it('para quem já é Premium, mostra a renovação e leva à loja', async () => {
    mockConfigured = true;
    mockApiGet.mockResolvedValue(premium);
    await renderScreen();

    expect(await screen.findByText('Você já é Premium. Assinatura anual: renova em 28/12/2027.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Assinar agora' })).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Gerenciar assinatura' }));
    expect(mockManage).toHaveBeenCalledWith('PLAY_STORE');
  });

  it('com a cobrança em retenção, pede para atualizar o pagamento em vez de vender de novo', async () => {
    mockApiGet.mockResolvedValue({ ...free, subscription: { ...subscription, billingIssue: true } });
    await renderScreen();

    expect(await screen.findByText(/não conseguiu cobrar a sua assinatura/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Assinar agora' })).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Gerenciar assinatura' })).toBeOnTheScreen();
  });

  it('sem conexão, não mostra preço nem botão de compra', async () => {
    mockOnline = false;
    mockConfigured = true;
    await renderScreen();

    expect(screen.getByText('A assinatura precisa de internet.')).toBeOnTheScreen();
    expect(screen.queryByText(/R\$/)).not.toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Assinar agora' })).not.toBeOnTheScreen();
  });

  it('com a fonte ampliada, o topo e o botão continuam na tela, uma vez cada', async () => {
    mockLargeText = true;
    await renderScreen();

    expect(await screen.findByRole('button', { name: 'Assinar agora' })).toBeOnTheScreen();
    expect(screen.getAllByText('Aprova.AI Premium')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Assinar agora' })).toHaveLength(1);
  });

  it('fecha voltando para a tela anterior', async () => {
    await renderScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Fechar' }));

    expect(mockBack).toHaveBeenCalled();
  });
});
