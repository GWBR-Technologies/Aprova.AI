const mockConfigure = jest.fn();
const mockSignOut = jest.fn();

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure: (options: unknown) => mockConfigure(options), signOut: async () => mockSignOut() },
  isCancelledResponse: () => false,
}));
jest.mock('expo-apple-authentication', () => ({}));

type AppConfig = { plugins: unknown[] };
const appConfig = jest.requireActual<(input: { config: AppConfig }) => AppConfig>('../../../app.config.js');

const IOS_CLIENT = '123-abc.apps.googleusercontent.com';

describe('login com Google no iOS', () => {
  beforeEach(() => jest.clearAllMocks());

  afterEach(() => {
    delete process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;
    delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  });

  it('entrega à biblioteca o cliente do iOS junto com o do servidor', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID = 'web.apps.googleusercontent.com';
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = IOS_CLIENT;
    let signIn!: typeof import('./provider-sign-in');
    jest.isolateModules(() => {
      signIn = jest.requireActual<typeof import('./provider-sign-in')>('./provider-sign-in');
    });

    await signIn.forgetGoogleAccount();

    expect(mockConfigure).toHaveBeenCalledWith({ webClientId: 'web.apps.googleusercontent.com', iosClientId: IOS_CLIENT });
  });

  it('sem o cliente do iOS, avisa que o login está indisponível sem chamar a biblioteca', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID = 'web.apps.googleusercontent.com';
    let signIn!: typeof import('./provider-sign-in');
    jest.isolateModules(() => {
      signIn = jest.requireActual<typeof import('./provider-sign-in')>('./provider-sign-in');
    });

    await expect(signIn.getGoogleCredential()).rejects.toThrow('Login indisponível neste aparelho.');
    expect(mockConfigure).not.toHaveBeenCalled();
  });

  it('sem o cliente do iOS, sair da conta não toca na biblioteca', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID = 'web.apps.googleusercontent.com';
    let signIn!: typeof import('./provider-sign-in');
    jest.isolateModules(() => {
      signIn = jest.requireActual<typeof import('./provider-sign-in')>('./provider-sign-in');
    });

    await signIn.forgetGoogleAccount();

    expect(mockConfigure).not.toHaveBeenCalled();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('registra no app o retorno do login a partir do cliente do iOS', () => {
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = IOS_CLIENT;

    expect(appConfig({ config: { plugins: ['expo-router'] } }).plugins).toEqual([
      'expo-router',
      ['@react-native-google-signin/google-signin', { iosUrlScheme: 'com.googleusercontent.apps.123-abc' }],
    ]);
  });

  it('sem o cliente do iOS, a configuração segue a do app.json', () => {
    const config = { plugins: ['expo-router'] };

    expect(appConfig({ config })).toBe(config);
  });
});
