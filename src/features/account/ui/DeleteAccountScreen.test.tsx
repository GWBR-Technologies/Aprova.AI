import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, Linking, type AlertButton } from 'react-native';

import { ApiRequestError } from '@/core/api/errors';

import { DeleteAccountScreen } from './DeleteAccountScreen';

let mockOnline = true;
let mockProvider: 'google' | 'apple' = 'google';
let mockNextId = 0;
const mockPost = jest.fn();
const mockDiscardAll = jest.fn();
const mockForget = jest.fn();
const mockConfirmWithApple = jest.fn();
const mockForgetGoogle = jest.fn();

jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'u1' }) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => `c${(mockNextId += 1)}` }));
jest.mock('@/core/api/http', () => ({
  apiPost: (...args: unknown[]) => mockPost(...args),
  session: { getProvider: () => mockProvider, forget: () => mockForget() },
}));
jest.mock('@/core/api/provider-sign-in', () => ({
  confirmWithApple: () => mockConfirmWithApple(),
  forgetGoogleAccount: () => mockForgetGoogle(),
}));
jest.mock('@/core/outbox/instance', () => ({ discardAllCommands: (userId: string) => mockDiscardAll(userId) }));

let alertButtons: AlertButton[] = [];
let alertMessage = '';

beforeEach(() => {
  jest.clearAllMocks();
  mockOnline = true;
  mockProvider = 'google';
  mockNextId = 0;
  mockPost.mockResolvedValue({ status: 'accepted' });
  mockDiscardAll.mockResolvedValue(undefined);
  mockForget.mockResolvedValue(undefined);
  mockForgetGoogle.mockResolvedValue(undefined);
  mockConfirmWithApple.mockResolvedValue({ authorizationCode: 'codigo' });
  alertButtons = [];
  alertMessage = '';
  jest.spyOn(Alert, 'alert').mockImplementation((_title, message, buttons) => {
    alertMessage = message ?? '';
    alertButtons = buttons ?? [];
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

const deleteButton = () => screen.getByRole('button', { name: 'Excluir minha conta' });
const understand = () => fireEvent(screen.getByLabelText('Entendi que não é possível desfazer'), 'valueChange', true);

async function confirmDeletion() {
  await fireEvent.press(deleteButton());
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

async function openAndUnderstand() {
  await render(<DeleteAccountScreen onClose={jest.fn()} />);
  await understand();
}

const sentIds = () => mockPost.mock.calls.map(([, envelope]) => (envelope as { commandId: string }).commandId);

describe('DeleteAccountScreen', () => {
  it('diz o que se perde, o que acontece com a assinatura e o que fica por um tempo', async () => {
    await render(<DeleteAccountScreen onClose={jest.fn()} />);

    expect(screen.getByText('• Suas redações, com as transcrições e as notas')).toBeOnTheScreen();
    expect(screen.getByText(/a cobrança continua até você cancelá-la na loja/)).toBeOnTheScreen();
    expect(screen.getByText(/código que não identifica você e a data/)).toBeOnTheScreen();
    expect(screen.queryByText('Acesso pela Apple')).not.toBeOnTheScreen();
  });

  it('só libera o botão depois de o aluno confirmar que entendeu', async () => {
    await render(<DeleteAccountScreen onClose={jest.fn()} />);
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

  it('depois do aceite do servidor, apaga a fila do aparelho e sai da conta', async () => {
    await openAndUnderstand();

    await confirmDeletion();

    expect(mockPost).toHaveBeenCalledWith('/v1/commands/request-account-deletion', expect.objectContaining({ payload: {} }));
    expect(mockDiscardAll).toHaveBeenCalledWith('u1');
    expect(mockForgetGoogle).toHaveBeenCalled();
    expect(mockForget).toHaveBeenCalled();
    expect(mockPost.mock.invocationCallOrder[0]).toBeLessThan(mockDiscardAll.mock.invocationCallOrder[0]);
    expect(alertMessage).toBe('Sua conta está sendo excluída e você saiu dela neste aparelho.');
  });

  it('sem resposta, não apaga nada e reenvia o mesmo pedido', async () => {
    mockPost.mockRejectedValueOnce(new ApiRequestError({ kind: 'network' }));
    await openAndUnderstand();

    await confirmDeletion();
    expect(screen.getByText(/repetir é seguro/)).toBeOnTheScreen();
    expect(mockDiscardAll).not.toHaveBeenCalled();
    expect(mockForget).not.toHaveBeenCalled();

    await confirmDeletion();
    expect(sentIds()).toEqual(['c1', 'c1']);
    expect(mockForget).toHaveBeenCalled();
  });

  it('recusa definitiva mantém a conta e o próximo toque monta outro pedido', async () => {
    mockPost.mockRejectedValue(new ApiRequestError({ kind: 'http', status: 404 }));
    await openAndUnderstand();

    await confirmDeletion();
    await confirmDeletion();

    expect(screen.getByText('O servidor não aceitou o pedido. Sua conta continua como estava.')).toBeOnTheScreen();
    expect(sentIds()).toEqual(['c1', 'c2']);
    expect(mockDiscardAll).not.toHaveBeenCalled();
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

    expect(mockPost).not.toHaveBeenCalled();
    expect(mockForget).not.toHaveBeenCalled();
    expect(deleteButton()).toBeEnabled();
  });

  it('manter a conta fecha a tela', async () => {
    const onClose = jest.fn();
    await render(<DeleteAccountScreen onClose={onClose} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Manter minha conta' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
