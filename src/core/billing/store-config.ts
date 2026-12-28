import { Platform } from 'react-native';

/**
 * Chave pública do RevenueCat para este aparelho; `null` sem configuração. As variáveis são citadas
 * por extenso porque o Expo só embute no app o que é lido assim.
 */
export function storeApiKey(): string | null {
  const key =
    Platform.OS === 'ios'
      ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY
      : Platform.OS === 'android'
        ? process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY
        : undefined;
  return key?.trim() || null;
}

/** Sem a chave, a tela de planos mostra os preços e a assinatura fica desativada, sem erro. */
export const isStoreConfigured = () => storeApiKey() !== null;
