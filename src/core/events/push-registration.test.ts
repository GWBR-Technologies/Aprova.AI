const mockGetPermissions = jest.fn();
const mockRequestPermissions = jest.fn();
const mockGetToken = jest.fn(async (_options: unknown) => ({ data: 'ExponentPushToken[abc]' }));
const mockEnqueue = jest.fn(async (_input: unknown) => undefined);
let mockExtra: Record<string, unknown> = {};

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: mockExtra };
    },
  },
}));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: () => mockGetPermissions(),
  requestPermissionsAsync: () => mockRequestPermissions(),
  getExpoPushTokenAsync: (options: unknown) => mockGetToken(options),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'c1' }));
jest.mock('@/core/outbox/instance', () => ({ enqueueCommand: (input: unknown) => mockEnqueue(input) }));
jest.mock('./push-listeners', () => ({ ensureEssayChannel: async () => undefined }));

type Registration = typeof import('./push-registration');

// O token registrado fica em memória: cada teste começa com o módulo limpo.
function load(): Registration {
  let registration: Registration | undefined;
  jest.isolateModules(() => {
    registration = jest.requireActual<Registration>('./push-registration');
  });
  return registration as Registration;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockExtra = { eas: { projectId: 'projeto' } };
  mockGetPermissions.mockResolvedValue({ granted: false, canAskAgain: true });
  mockRequestPermissions.mockResolvedValue({ granted: true, canAskAgain: true });
});

describe('registerDevice', () => {
  it('sem projectId do EAS não pede permissão nem oferece o aviso', async () => {
    mockExtra = {};
    const { canOfferPush, registerDevice } = load();

    await expect(canOfferPush()).resolves.toBe(false);
    await expect(registerDevice('u1', { ask: true })).resolves.toBe(false);
    expect(mockRequestPermissions).not.toHaveBeenCalled();
    expect(mockEnqueue).not.toHaveBeenCalled();
  });

  it('na abertura do app não abre o pedido de permissão', async () => {
    const { registerDevice } = load();

    await expect(registerDevice('u1', { ask: false })).resolves.toBe(false);
    expect(mockRequestPermissions).not.toHaveBeenCalled();
  });

  it('quando o aluno aceita, envia o token pelo outbox e o guarda para o logout', async () => {
    const { registerDevice, registeredPushToken } = load();

    await expect(registerDevice('u1', { ask: true })).resolves.toBe(true);

    expect(mockGetToken).toHaveBeenCalledWith({ projectId: 'projeto' });
    expect(mockEnqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u1',
        route: 'register-push-token',
        command: expect.objectContaining({ payload: { token: 'ExponentPushToken[abc]' } }),
      }),
    );
    expect(registeredPushToken()).toBe('ExponentPushToken[abc]');
  });

  it('sem a permissão não há registro', async () => {
    mockRequestPermissions.mockResolvedValue({ granted: false, canAskAgain: false });
    const { registerDevice } = load();

    await expect(registerDevice('u1', { ask: true })).resolves.toBe(false);
    expect(mockEnqueue).not.toHaveBeenCalled();
  });
});
