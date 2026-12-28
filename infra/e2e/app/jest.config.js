// Roda o código do app no Node, com os módulos nativos imitados. Não substitui o teste num aparelho.
const path = require('node:path');

const preset = require.resolve('babel-preset-expo', { paths: [path.dirname(require.resolve('expo/package.json'))] });
const mock = (name) => `<rootDir>/infra/e2e/app/mocks/${name}.js`;
// Na rodada com um acervo de verdade (E2E_ACERVO), o rodar.sh prepara o pacote dele como no build e aponta aqui.
const pacote = process.env.E2E_PACOTE;

module.exports = {
  rootDir: '../../..',
  roots: ['<rootDir>/src', '<rootDir>/infra/e2e/app'],
  testMatch: [`<rootDir>/infra/e2e/app/${pacote ? 'acervo' : 'fluxo'}.e2e.js`],
  testEnvironment: 'node',
  testTimeout: 90_000,
  cacheDirectory: '/tmp/jest-e2e',
  transform: { '^.+\\.[jt]sx?$': ['babel-jest', { presets: [preset], babelrc: false, configFile: false }] },
  setupFiles: ['<rootDir>/infra/e2e/app/preparar.js'],
  moduleNameMapper: {
    '^react-native$': mock('react-native'),
    '^expo-secure-store$': mock('expo-secure-store'),
    '^expo-sqlite$': mock('expo-sqlite'),
    '^expo-crypto$': mock('expo-crypto'),
    '^expo-constants$': mock('expo-constants'),
    '^expo-file-system$': mock('expo-file-system'),
    '^expo-apple-authentication$': mock('expo-apple-authentication'),
    '^expo-notifications$': mock('expo-notifications'),
    '^react-native-purchases$': mock('react-native-purchases'),
    // O pacote do build é o vazio do teste, mesmo que a máquina tenha um acervo em assets/content/.
    '^.*/assets/content/(pack|revision)\\.json$': pacote ? `${pacote}/assets/content/$1.json` : '<rootDir>/infra/e2e/app/mocks/$1.json',
    '^@react-native-google-signin/google-signin$': mock('google-signin'),
    '^@react-native-community/netinfo$': mock('netinfo'),
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@contracts/(.*)$': '<rootDir>/contracts/$1',
  },
};
