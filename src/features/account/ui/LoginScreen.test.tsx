import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ApiRequestError } from '@/core/api/errors';

import { LoginScreen } from './LoginScreen';

const mockSignIn = jest.fn();
let mockReason = 'none';

let mockOnline = true;
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedOut', reason: mockReason }) }));
jest.mock('@/core/api/http', () => ({ session: { signIn: (...args: unknown[]) => mockSignIn(...args) } }));
let mockDevLogin = false;
jest.mock('@/core/api/dev-login', () => ({
  isDevLoginAvailable: () => mockDevLogin,
  getDevCredential: async () => ({ idToken: 'id-teste' }),
}));
jest.mock('@/core/api/provider-sign-in', () => ({
  SignInUnavailableError: class extends Error {},
  getGoogleCredential: async () => ({ idToken: 'id-token' }),
  getAppleCredential: async () => ({ idToken: 'id-apple', appleUser: 'apple-user' }),
  isAppleSignInAvailable: async () => true,
}));

async function signInWithGoogle() {
  await render(<LoginScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Continuar com Google' }));
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

describe('LoginScreen', () => {
  beforeEach(() => {
    mockReason = 'none';
    mockOnline = true;
    mockDevLogin = false;
  });

  it('só oferece o aluno de teste no ambiente local, e o entrega ao login do Google', async () => {
    mockSignIn.mockResolvedValue(undefined);
    await render(<LoginScreen />);
    expect(screen.queryByRole('button', { name: 'Entrar como aluno de teste' })).not.toBeOnTheScreen();
    await screen.unmount();

    mockDevLogin = true;
    await render(<LoginScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Entrar como aluno de teste' }));
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

    expect(mockSignIn).toHaveBeenCalledWith('google', 'id-teste', undefined);
  });

  it('sem conexão, diz que entrar precisa de internet e não deixa tentar', async () => {
    mockOnline = false;
    await render(<LoginScreen />);

    expect(screen.getByText('Para entrar é preciso internet.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Continuar com Google' })).toBeDisabled();
    expect(await screen.findByRole('button', { name: 'Continuar com Apple' })).toBeDisabled();
  });

  it('entrega à sessão o identificador da Apple', async () => {
    mockSignIn.mockResolvedValue(undefined);
    await render(<LoginScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Continuar com Apple' }));
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

    expect(mockSignIn).toHaveBeenCalledWith('apple', 'id-apple', 'apple-user');
  });

  it('diz que o acesso da Apple foi retirado e que os envios ficaram', async () => {
    mockReason = 'revoked';

    await render(<LoginScreen />);

    expect(screen.getByText(/conta Apple foi retirado. O que ainda não foi enviado continua neste aparelho/)).toBeOnTheScreen();
  });

  it('confirma a exclusão a quem acabou de sair por causa dela', async () => {
    mockReason = 'deleted';

    await render(<LoginScreen />);

    expect(screen.getByText('A exclusão da sua conta foi aceita e você saiu dela neste aparelho.')).toBeOnTheScreen();
  });

  it('mostra a mensagem do servidor quando a conta ainda está sendo excluída', async () => {
    const apiError = { code: 'ACCOUNT_DELETING' as const, message: 'Sua conta ainda está sendo excluída.', correlationId: 'x' };
    mockSignIn.mockRejectedValue(new ApiRequestError({ kind: 'http', status: 409, apiError }));

    await signInWithGoogle();

    expect(screen.getByText('Sua conta ainda está sendo excluída.')).toBeOnTheScreen();
  });

  it('nas outras falhas, pede para conferir a conexão', async () => {
    mockSignIn.mockRejectedValue(new ApiRequestError({ kind: 'network' }));

    await signInWithGoogle();

    expect(screen.getByText('Não foi possível entrar. Verifique a conexão e tente de novo.')).toBeOnTheScreen();
  });
});
