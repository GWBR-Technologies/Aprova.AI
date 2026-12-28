import { AppText } from './AppText';

/**
 * Aviso discreto no lugar do que o modo offline esconde. A regra é uma só: sem conexão, aparece o
 * que está no aparelho, e o que depende do servidor some.
 */
export function OfflineNotice({ message }: { message: string }) {
  return (
    <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
      {message}
    </AppText>
  );
}
