import { useWindowDimensions } from 'react-native';

/** A partir daqui, o que fica lado a lado não cabe: passa a ficar um embaixo do outro. */
export const LARGE_TEXT_SCALE = 1.3;

/** `true` quando o aluno aumentou a fonte do aparelho. */
export function useLargeText(): boolean {
  return useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
}
