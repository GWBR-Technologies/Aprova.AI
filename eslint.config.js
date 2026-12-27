// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*", "backend/*"],
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      // O índice de ícones leva a biblioteca inteira para o app: só o tipo pode vir de lá.
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "lucide-react-native",
              allowTypeImports: true,
              message: "Importe os ícones de '@/components/icons'.",
            },
          ],
        },
      ],
    },
  }
]);
