// A build do ambiente local precisa sair no simulador sem certificado de desenvolvimento.
type Entitlements = Record<string, unknown>;
type Mod = (input: { modResults: Entitlements; modRequest: object }) => Promise<{ modResults: Entitlements }>;
type AppConfig = { plugins: unknown[]; mods?: { ios?: { entitlements?: Mod } } };

const appConfig = jest.requireActual<(input: { config: AppConfig }) => AppConfig>('../../../app.config.js');
const APPLE = 'com.apple.developer.applesignin';

describe('build do ambiente local', () => {
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_DEV_LOGIN_URL;
  });

  it('sai sem o direito de Entrar com a Apple e mantém os outros', async () => {
    process.env.EXPO_PUBLIC_DEV_LOGIN_URL = 'http://127.0.0.1:34020/e2e/token';

    const mod = appConfig({ config: { plugins: [] } }).mods?.ios?.entitlements;
    const result = await mod?.({ modResults: { [APPLE]: ['Default'], 'aps-environment': 'development' }, modRequest: {} });

    expect(result?.modResults).toEqual({ 'aps-environment': 'development' });
  });

  it.each([undefined, 'https://api.exemplo.com/e2e/token'])('fora dele a configuração não muda (%s)', (url) => {
    if (url) process.env.EXPO_PUBLIC_DEV_LOGIN_URL = url;
    const config = { plugins: [] };

    expect(appConfig({ config })).toBe(config);
  });
});
