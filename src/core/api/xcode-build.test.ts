// O ciclo de vida por cenas só entra no projeto iOS quando o Xcode da máquina pede.
const mockXcodebuild = jest.fn();

jest.mock('child_process', () => ({ execFileSync: () => mockXcodebuild() }));

type AppConfig = { plugins: unknown[] };
const appConfig = jest.requireActual<(input: { config: AppConfig }) => AppConfig>('../../../app.config.js');
const { expo } = jest.requireActual<{ expo: AppConfig }>('../../../app.json');
const scenes = (enableSceneSupport: boolean) => ['expo-build-properties', { ios: { enableSceneSupport } }];

describe('ciclo de vida por cenas no iOS', () => {
  it('o app.json declara o suporte', () => {
    expect(expo.plugins).toContainEqual(scenes(true));
  });

  it.each(['Xcode 27.0\nBuild version 27A1', 'Xcode 27.2\nBuild version 27C1'])('com %s, vale o que o app.json declara', (version) => {
    mockXcodebuild.mockReturnValue(version);
    const config = { plugins: [scenes(true)] };

    expect(appConfig({ config })).toBe(config);
  });

  it('com o Xcode 26, desliga e deixa o projeto como era', () => {
    mockXcodebuild.mockReturnValue('Xcode 26.4\nBuild version 17E1');

    expect(appConfig({ config: { plugins: ['expo-router', scenes(true)] } }).plugins).toEqual(['expo-router', scenes(false)]);
  });

  it('sem Xcode na máquina, vale o que o app.json declara', () => {
    mockXcodebuild.mockImplementation(() => {
      throw new Error('ENOENT');
    });
    const config = { plugins: [scenes(true)] };

    expect(appConfig({ config })).toBe(config);
  });
});
