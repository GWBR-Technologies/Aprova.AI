import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, Linking, type AlertButton } from 'react-native';

import { ApiRequestError } from '@/core/api/errors';

import { DeleteAccountScreen } from './DeleteAccountScreen';

let mockOnline = true;
let mockProvider: 'google' | 'apple' = 'google';
let mockNextId = 0;
const mockPost = jest.fn();
const mockConfirmWithApple = jest.fn();
const mockRequestDeletion = jest.fn(async (send: () => Promise<unknown>) => {
  await send();
});
const mockApiGet = jest.fn<Promise<unknown>, [string]>();

jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'u1' }) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => `c${(mockNextId += 1)}` }));
jest.mock('@/core/api/http', () => ({
  apiGet: (path: string) => mockApiGet(path),
  apiPost: (...args: unknown[]) => mockPost(...args),
  session: {
    getProvider: () => mockProvider,
    requestDeletion: (send: () => Promise<unknown>) => mockRequestDeletion(send),
  },
}));
jest.mock('@/core/api/provider-sign-in', () => ({ confirmWithApple: () => mockConfirmWithApple() }));
jest.mock('@/core/outbox/instance', () => ({}));

let alertButtons: AlertButton[] = [];
let alertMessage = '';

beforeEach(() => {
  jest.clearAllMocks();
  mockOnline = true;
  mockProvider = 'google';
  mockNextId = 0;
  mockPost.mockResolvedValue({ status: 'accepted' });
  mockApiGet.mockResolvedValue({ plan: 'FREE', essayQuota: null, subscription: null, asOf: '' });
  mockConfirmWithApple.mockResolvedValue({ authorizationCode: 'codigo' });
  alertButtons = [];
  alertMessage = '';
  jest.spyOn(Alert, 'alert').mockImplementation((_title, message, buttons) => {
    alertMessage = message ?? '';
    alertButtons = buttons ?? [];
  });
});

let client: QueryClient;

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

async function renderScreen(onClose = jest.fn()) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <DeleteAccountScreen onClose={onClose} />
    </QueryClientProvider>,
  );
}

const deleteButton = () => screen.getByRole('button', { name: 'Excluir minha conta' });
const understand = () => fireEvent(screen.getByLabelText('Entendi que não é possível desfazer'), 'valueChange', true);

async function confirmDeletion() {
  await fireEvent.press(deleteButton());
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

async function openAndUnderstand() {
  await renderScreen();
  await understand();
}

const sentIds = () => mockPost.mock.calls.map(([, envelope]) => (envelope as { commandId: string }).commandId);

describe('DeleteAccountScreen', () => {
  it('com assinatura ativa, avisa que excluir não a cancela e leva à loja', async () => {
    mockApiGet.mockResolvedValue({
      plan: 'PREMIUM',
      essayQuota: { limit: 5, used: 0, resetsAt: '2027-01-01T03:00:00Z' },
      subscription: { store: 'PLAY_STORE', period: 'ANNUAL', willRenew: true, periodEndsAt: '2027-12-28T12:00:00Z', billingIssue: false },
      asOf: '',
    });
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await renderScreen();

    expect(await screen.findByText(/Excluir a conta não a cancela/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Gerenciar assinatura' }));
    expect(open).toHaveBeenCalledWith(expect.stringContaining('play.google.com'));
  });

  it('diz o que se perde, o que acontece com a assinatura e o que fica por um tempo', async () => {
    await renderScreen();

    expect(screen.getByText('• Suas redações, com as transcrições e as notas')).toBeOnTheScreen();
    expect(screen.getByText(/a cobrança continua até você cancelá-la na loja/)).toBeOnTheScreen();
    expect(screen.getByText(/código que não identifica você e a data/)).toBeOnTheScreen();
    expect(screen.queryByText('Acesso pela Apple')).not.toBeOnTheScreen();
  });

  it('só libera o botão depois de o aluno confirmar que entendeu', async () => {
    await renderScreen();
    expect(deleteButton()).toBeDisabled();

    await understand();

    expect(deleteButton()).toBeEnabled();
  });

  it('sem conexão, não deixa pedir e diz por quê', async () => {
    mockOnline = false;
    await openAndUnderstand();

    expect(deleteButton()).toBeDisabled();
    expect(screen.getByText('A exclusão precisa de conexão com a internet.')).toBeOnTheScreen();
  });

  it('envia o pedido pela sessão e avisa que foi aceito', async () => {
    await openAndUnderstand();

    await confirmDeletion();

    expect(mockPost).toHaveBeenCalledWith('/v1/commands/request-account-deletion', expect.objectContaining({ payload: {} }));
    expect(mockRequestDeletion).toHaveBeenCalledTimes(1);
    expect(alertMessage).toBe('Sua conta está sendo excluída e você saiu dela neste aparelho.');
  });

  it('sem resposta, avisa e reenvia o mesmo pedido', async () => {
    mockPost.mockRejectedValueOnce(new ApiRequestError({ kind: 'network' }));
    await openAndUnderstand();

    await confirmDeletion();
    expect(screen.getByText(/repetir é seguro/)).toBeOnTheScreen();
    expect(alertMessage).toBe('');

    await confirmDeletion();
    expect(sentIds()).toEqual(['c1', 'c1']);
    expect(alertMessage).not.toBe('');
  });

  it('recusa definitiva mantém a conta e o próximo toque monta outro pedido', async () => {
    mockPost.mockRejectedValue(new ApiRequestError({ kind: 'http', status: 404 }));
    await openAndUnderstand();

    await confirmDeletion();
    await confirmDeletion();

    expect(screen.getByText('O servidor não aceitou o pedido. Sua conta continua como estava.')).toBeOnTheScreen();
    expect(sentIds()).toEqual(['c1', 'c2']);
    expect(alertMessage).toBe('');
  });

  it('quem entrou com a Apple confirma nela e recebe a orientação', async () => {
    mockProvider = 'apple';
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await openAndUnderstand();
    expect(screen.getByText('Acesso pela Apple')).toBeOnTheScreen();

    await confirmDeletion();
    alertButtons.find((button) => button.text === 'Ver instruções')?.onPress?.();

    expect(mockPost).toHaveBeenCalledWith(
      '/v1/commands/request-account-deletion',
      expect.objectContaining({ payload: { appleAuthorizationCode: 'codigo' } }),
    );
    expect(openURL).toHaveBeenCalledWith('https://support.apple.com/pt-br/102571');
  });

  it('desistir na tela da Apple não pede a exclusão', async () => {
    mockProvider = 'apple';
    mockConfirmWithApple.mockResolvedValue(null);
    await openAndUnderstand();

    await confirmDeletion();

    expect(mockRequestDeletion).not.toHaveBeenCalled();
    expect(deleteButton()).toBeEnabled();
  });

  it('manter a conta fecha a tela', async () => {
    const onClose = jest.fn();
    await renderScreen(onClose);

    await fireEvent.press(screen.getByRole('button', { name: 'Manter minha conta' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
