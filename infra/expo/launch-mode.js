// Plugin de configuração do Expo: a MainActivity nasce como singleTask, e o Android pode então cancelar a compra
// quando o aluno sai do app para confirmá-la no app do banco. O RevenueCat pede standard ou singleTop.
// https://revenuecat.com/docs/getting-started/installation/reactnative
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

function usarSingleTop(manifest) {
  AndroidConfig.Manifest.getMainActivityOrThrow(manifest).$['android:launchMode'] = 'singleTop';
  return manifest;
}

module.exports = (config) =>
  withAndroidManifest(config, (resultado) => {
    resultado.modResults = usarSingleTop(resultado.modResults);
    return resultado;
  });
module.exports.usarSingleTop = usarSingleTop;
