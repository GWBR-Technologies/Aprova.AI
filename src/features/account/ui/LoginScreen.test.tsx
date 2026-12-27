import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ApiRequestError } from '@/core/api/errors';

import { LoginScreen } from './LoginScreen';

const mockSignIn = jest.fn();

jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedOut', reason: 'none' }) }));
jest.mock('@/core/api/http', () => ({ session: { signIn: (...args: unknown[]) => mockSignIn(...args) } }));
jest.mock('@/core/api/provider-sign-in', () => ({
  SignInUnavailableError: class extends Error {},
  getGoogleIdToken: async () => 'id-token',
  getAppleIdToken: async () => null,
  isAppleSignInAvailable: async () => false,
}));

async function signInWithGoogle() {
  await render(<LoginScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Continuar com Google' }));
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

describe('LoginScreen', () => {
  it('mostra a mensagem do servidor quando a conta ainda está sendo excluída', async () => {
    const apiError = { code: 'INTERNAL_ERROR' as const, message: 'Sua conta ainda está sendo excluída.', correlationId: 'x' };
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
