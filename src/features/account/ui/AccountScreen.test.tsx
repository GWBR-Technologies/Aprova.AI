import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, Linking } from 'react-native';

import type { EntitlementsView } from '@contracts/queries/get-entitlements.query';
import type { StudyProfileView } from '@contracts/queries/get-study-profile.query';

import { AccountScreen } from './AccountScreen';

const mockSignOut = jest.fn(async (_pushToken?: string) => undefined);
const mockCountPending = jest.fn<Promise<number>, [string]>();
const mockDiscardAll = jest.fn(async (_userId: string) => undefined);
const mockApiGet = jest.fn<Promise<unknown>, [string]>();
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/core/api/http', () => ({
  session: { signOut: (pushToken?: string) => mockSignOut(pushToken) },
  apiGet: (path: string) => mockApiGet(path),
}));
jest.mock('@/core/api/use-session', () => ({
  useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }),
}));
jest.mock('@/core/outbox/instance', () => ({
  countPendingCommands: (userId: string) => mockCountPending(userId),
  discardAllCommands: (userId: string) => mockDiscardAll(userId),
  listOutbox: async () => [],
}));
jest.mock('@/core/events/push-registration', () => ({ registeredPushToken: () => 'ExponentPushToken[abc]' }));
let mockOnline = true;
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));

const premium: EntitlementsView = {
  plan: 'PREMIUM',
  asOf: '2026-10-31T12:00:00Z',
  essayQuota: { limit: 5, used: 1, resetsAt: '2026-11-01T03:00:00Z' },
  subscription: null,
};
const free: EntitlementsView = { plan: 'FREE', asOf: '2026-10-31T12:00:00Z', essayQuota: null, subscription: null };
const profile: StudyProfileView = {
  targetExam: 'fuvest',
  examHorizon: null,
  examHorizonSetAt: null,
  dailyStudyMinutes: null,
  hardestArea: null,
  scoreGoals: { enem: null, fuvest: 720, unicamp: null },
  pushEnabled: null,
  dailyReminderEnabled: null,
  pomodoro: null,
  asOf: '2026-10-31T12:00:00Z',
};

const consents = {
  consents: [{ purpose: 'essay_ai', requiredVersion: 'provisorio-1', granted: true, recorded: null }],
  asOf: '2026-10-31T12:00:00Z',
};

let client: QueryClient;

async function renderAccount(waitForPlan = true) {
  // gcTime 0 evita temporizadores abertos depois do teste.
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <AccountScreen />
    </QueryClientProvider>,
  );
  // Espera a consulta do plano para o estado não mudar depois do teste.
  if (waitForPlan) await screen.findByText(/^Plano /);
}

beforeEach(() => {
  mockOnline = true;
  mockSignOut.mockClear();
  mockCountPending.mockReset();
  mockDiscardAll.mockClear();
  mockPush.mockClear();
  mockApiGet.mockReset();
  mockApiGet.mockImplementation(async (path) => {
    if (path === '/v1/me/study-profile') return profile;
    if (path === '/v1/me/consents') return consents;
    return premium;
  });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

describe('AccountScreen', () => {
  it('sem conexão, esconde plano, uso de IA e exclusão, e mantém o que funciona no aparelho', async () => {
    mockOnline = false;
    await renderAccount(false);

    expect(screen.getByText('Plano, uso de IA e exclusão da conta precisam de internet.')).toBeOnTheScreen();
    expect(screen.queryByText(/^Plano (Premium|gratuito)/)).not.toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Uso de IA/ })).not.toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Excluir minha conta' })).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cronograma de estudo' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sair da conta' })).toBeOnTheScreen();
    expect(mockApiGet).not.toHaveBeenCalledWith('/v1/me/entitlements');
  });

  it('mostra o plano e a cota que o servidor informou', async () => {
    await renderAccount();

    expect(screen.getByText('Plano Premium')).toBeOnTheScreen();
    expect(screen.getByText(/1 de 5 usadas\. Renova em 01\/11/)).toBeOnTheScreen();
    expect(mockApiGet).toHaveBeenCalledWith('/v1/me/entitlements');
  });

  it('no plano gratuito não promete redações ilimitadas e leva aos planos', async () => {
    mockApiGet.mockImplementation(async (path) => (path === '/v1/me/study-profile' ? profile : free));
    await renderAccount();

    expect(screen.getByText('Plano gratuito')).toBeOnTheScreen();
    expect(screen.queryByText(/ilimitad/i)).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver planos' }));
    expect(mockPush).toHaveBeenCalledWith('/paywall');
  });

  it('com assinatura, mostra o que acontece na data e leva à loja onde ela foi feita', async () => {
    const subscribed: EntitlementsView = {
      ...premium,
      subscription: { store: 'APP_STORE', period: 'MONTHLY', willRenew: false, periodEndsAt: '2027-01-15T12:00:00Z', billingIssue: true },
    };
    mockApiGet.mockImplementation(async (path) => (path === '/v1/me/entitlements' ? subscribed : consents));
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await renderAccount();

    expect(screen.getByText('Assinatura mensal: termina em 15/01/2027.')).toBeOnTheScreen();
    expect(screen.getByText(/não conseguiu cobrar a sua assinatura/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Gerenciar assinatura' }));
    expect(open).toHaveBeenCalledWith('https://apps.apple.com/account/subscriptions');
  });

  it('oferece nova tentativa quando o plano não carrega', async () => {
    let failures = 1;
    mockApiGet.mockImplementation(async (path) => {
      if (path === '/v1/me/study-profile') return profile;
      if (failures-- > 0) throw new Error('rede');
      return premium;
    });
    await renderAccount(false);

    await fireEvent.press(await screen.findByRole('button', { name: 'Tentar de novo' }));

    expect(await screen.findByText('Plano Premium')).toBeOnTheScreen();
  });

  it('mostra o vestibular e o objetivo do perfil, sem dados de exemplo', async () => {
    await renderAccount();

    expect(await screen.findByRole('button', { name: 'Vestibular principal, Fuvest' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Objetivo de nota, 720 pontos' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cronograma de estudo' })).toBeOnTheScreen();
    expect(screen.queryByText('Conquistas')).not.toBeOnTheScreen();
    expect(screen.queryByText(/Ana Souza|750 pontos/)).not.toBeOnTheScreen();
  });

  it('mostra a autorização de IA e leva à tela de revogação', async () => {
    await renderAccount();

    await fireEvent.press(await screen.findByRole('button', { name: 'Uso de IA na redação, Autorizado' }));

    expect(mockPush).toHaveBeenCalledWith('/uso-de-ia');
  });

  it('leva ao feedback geral, também sem conexão', async () => {
    mockOnline = false;
    await renderAccount(false);

    await fireEvent.press(await screen.findByRole('button', { name: 'Enviar feedback' }));

    expect(mockPush).toHaveBeenCalledWith({ pathname: '/relatar', params: { from: 'settings' } });
  });

  it('leva à exclusão da conta', async () => {
    await renderAccount();

    await fireEvent.press(screen.getByRole('button', { name: 'Excluir minha conta' }));

    expect(mockPush).toHaveBeenCalledWith('/excluir-conta');
  });

  it('sai direto quando não há envios pendentes', async () => {
    mockCountPending.mockResolvedValue(0);
    const alert = jest.spyOn(Alert, 'alert');
    await renderAccount();

    await fireEvent.press(screen.getByRole('button', { name: 'Sair da conta' }));

    await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
    // O servidor para de avisar este aparelho sobre a conta que saiu.
    expect(mockSignOut).toHaveBeenCalledWith('ExponentPushToken[abc]');
    expect(alert).not.toHaveBeenCalled();
    expect(mockDiscardAll).not.toHaveBeenCalled();
  });

  it('exige confirmação explícita antes de descartar envios pendentes ao sair', async () => {
    mockCountPending.mockResolvedValue(2);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderAccount();

    await fireEvent.press(screen.getByRole('button', { name: 'Sair da conta' }));

    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(mockDiscardAll).not.toHaveBeenCalled();

    const buttons = alert.mock.calls[0][2] ?? [];
    await act(async () => {
      buttons.find((button) => button.text === 'Sair e descartar')?.onPress?.();
    });

    await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
    expect(mockDiscardAll).toHaveBeenCalledWith('user-1');
  });

  it('mostra erro com ação de tentar de novo quando a saída falha', async () => {
    mockCountPending.mockResolvedValue(0);
    mockSignOut.mockRejectedValueOnce(new Error('falha'));
    await renderAccount();

    await fireEvent.press(screen.getByRole('button', { name: 'Sair da conta' }));

    expect(await screen.findByText('Não foi possível sair agora. Tente de novo.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sair da conta' })).toBeEnabled();
  });
});
