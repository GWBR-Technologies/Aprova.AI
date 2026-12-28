// Só o que depende do ambiente; o resto da configuração fica no app.json.
const LOCAL_TEST = /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)([:/]|$)/;

// Com "Entrar com a Apple", o Expo exige certificado de desenvolvimento até para o simulador. A build
// do ambiente local entra como aluno de teste, então vai sem esse direito.
function withoutAppleSignIn(config) {
  const { withEntitlementsPlist } = require('expo/config-plugins');
  return withEntitlementsPlist(config, (mod) => {
    delete mod.modResults['com.apple.developer.applesignin'];
    return mod;
  });
}

const isBuildProperties = (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-build-properties';

function hasXcodeBefore27() {
  const { execFileSync } = require('child_process');
  try {
    const output = execFileSync('xcodebuild', ['-version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return Number(/Xcode (\d+)/.exec(output)?.[1]) < 27;
  } catch {
    return false; // Sem Xcode na máquina, vale o que o app.json declara.
  }
}

// Só o app compilado com o Xcode 27 precisa do ciclo de vida por cenas para abrir no iOS 27. Com um
// Xcode anterior, o projeto iOS continua como era.
function withSceneSupportForXcode(config) {
  if (!config.plugins?.some(isBuildProperties) || !hasXcodeBefore27()) return config;
  const withoutScenes = ([name, props]) => [name, { ...props, ios: { ...props.ios, enableSceneSupport: false } }];
  return { ...config, plugins: config.plugins.map((plugin) => (isBuildProperties(plugin) ? withoutScenes(plugin) : plugin)) };
}

function withGoogleOnIos(config) {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (!iosClientId) return config;
  // No iOS, o login com Google volta ao app pelo id do cliente escrito ao contrário.
  const iosUrlScheme = iosClientId.split('.').reverse().join('.');
  return {
    ...config,
    plugins: [...(config.plugins ?? []), ['@react-native-google-signin/google-signin', { iosUrlScheme }]],
  };
}

module.exports = ({ config }) => {
  const app = withGoogleOnIos(withSceneSupportForXcode(config));
  return LOCAL_TEST.test(process.env.EXPO_PUBLIC_DEV_LOGIN_URL ?? '') ? withoutAppleSignIn(app) : app;
};
