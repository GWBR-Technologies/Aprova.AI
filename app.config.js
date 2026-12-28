// Só o que depende do ambiente; o resto da configuração fica no app.json.
module.exports = ({ config }) => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (!iosClientId) return config;
  // No iOS, o login com Google volta ao app pelo id do cliente escrito ao contrário.
  const iosUrlScheme = iosClientId.split('.').reverse().join('.');
  return {
    ...config,
    plugins: [...(config.plugins ?? []), ['@react-native-google-signin/google-signin', { iosUrlScheme }]],
  };
};
