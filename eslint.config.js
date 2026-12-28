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
      // O índice de ícones e o de cada fonte levam o pacote inteiro para o app.
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "lucide-react-native",
              allowTypeImports: true,
              message: "Importe os ícones de '@/components/icons'.",
            },
            {
              name: "@expo-google-fonts/inter",
              message: "Importe o peso pelo subcaminho, como em src/constants/fonts.ts.",
            },
            {
              name: "@expo-google-fonts/poppins",
              message: "Importe o peso pelo subcaminho, como em src/constants/fonts.ts.",
            },
          ],
        },
      ],
    },
  }
]);
