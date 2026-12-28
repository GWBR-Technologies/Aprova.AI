import { AppState, type AppStateStatus } from 'react-native';

import { watchAppleAccess } from './apple-access';

let mockProvider: 'google' | 'apple' = 'apple';
const mockSignOut = jest.fn(async (..._args: unknown[]) => undefined);
const mockState = jest.fn(async (_user: string) => 1);
const mockRemove = jest.fn();
let mockRevoke: () => void = () => undefined;

jest.mock('@/core/api/http', () => ({
  session: {
    getProvider: () => mockProvider,
    getAppleUser: () => 'apple-user',
    signOut: (...args: unknown[]) => mockSignOut(...args),
  },
}));
jest.mock('@/core/events/push-registration', () => ({ registeredPushToken: () => 'push-1' }));
jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationCredentialState: { REVOKED: 0, AUTHORIZED: 1, NOT_FOUND: 2, TRANSFERRED: 3 },
  getCredentialStateAsync: (user: string) => mockState(user),
  addRevokeListener: (listener: () => void) => {
    mockRevoke = listener;
    return { remove: mockRemove };
  },
}));

let changeAppState: (status: AppStateStatus) => void = () => undefined;

beforeEach(() => {
  jest.clearAllMocks();
  mockProvider = 'apple';
  mockState.mockResolvedValue(1);
  mockRevoke = () => undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    changeAppState = listener as (status: AppStateStatus) => void;
    return { remove: mockRemove } as never;
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('watchAppleAccess', () => {
  it('sai uma só vez quando a Apple avisa que o acesso foi retirado', async () => {
    watchAppleAccess();
    await settle();
    expect(mockSignOut).not.toHaveBeenCalled();

    mockRevoke();
    mockRevoke();

    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledWith('push-1', 'revoked');
  });

  it.each([
    ['retirado', 0],
    ['não encontrado', 2],
  ])('ao entrar, sai se o acesso está %s', async (_label, state) => {
    mockState.mockResolvedValue(state);

    watchAppleAccess();
    await settle();

    expect(mockState).toHaveBeenCalledWith('apple-user');
    expect(mockSignOut).toHaveBeenCalledWith('push-1', 'revoked');
  });

  it('confere de novo ao voltar ao primeiro plano', async () => {
    watchAppleAccess();
    await settle();
    mockState.mockResolvedValue(0);

    changeAppState('active');
    await settle();

    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it('sem resposta da Apple, mantém a sessão', async () => {
    mockState.mockRejectedValue(new Error('simulador'));

    watchAppleAccess();
    await settle();

    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('depois de parar, não encerra a sessão de quem entrou em seguida', async () => {
    const stop = watchAppleAccess();
    await settle();

    stop();
    mockRevoke();

    expect(mockRemove).toHaveBeenCalledTimes(2);
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('não observa quem entrou com o Google', async () => {
    mockProvider = 'google';

    watchAppleAccess();
    await settle();

    expect(mockState).not.toHaveBeenCalled();
    expect(AppState.addEventListener).not.toHaveBeenCalled();
  });
});
