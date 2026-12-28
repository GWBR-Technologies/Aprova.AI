import * as SecureStore from 'expo-secure-store';

// Lembra, neste aparelho, que o questionário já foi oferecido à conta: ele não volta a abrir sozinho.
const keyOf = (userId: string) => `onboarding.${userId}`;

export async function wasOnboardingOffered(userId: string): Promise<boolean> {
  return (await SecureStore.getItemAsync(keyOf(userId))) !== null;
}

export async function markOnboardingOffered(userId: string): Promise<void> {
  await SecureStore.setItemAsync(keyOf(userId), 'on');
}

export async function forgetOnboardingOffer(userId: string): Promise<void> {
  await SecureStore.deleteItemAsync(keyOf(userId));
}
