import { Linking, StyleSheet, View } from 'react-native';

import type { ExamId } from '@contracts/queries/get-study-profile.query';

import { AppText } from './AppText';
import { Button } from './Button';
import { CONTENT_LICENSES } from '@/constants/content-license';
import { Spacing } from '@/constants/theme';
import { useIsOnline } from '@/hooks/use-is-online';

export type ContentCreditProps = {
  exam: ExamId;
  credit: string;
  /** Prova oficial. */
  sourceUrl?: string;
  /** Falso durante o simulado, para não tirar o aluno da prova: fica só o nome da licença. */
  links?: boolean;
};

/** Crédito do conteúdo de prova, com a licença e a origem. Sem conexão, os links somem. */
export function ContentCredit({ exam, credit, sourceUrl, links = true }: ContentCreditProps) {
  const online = useIsOnline();
  const license = CONTENT_LICENSES[exam];
  const open = links && online;
  // O endereço vem do conteúdo publicado: só HTTPS é aberto.
  const source = sourceUrl?.startsWith('https://') ? sourceUrl : null;

  return (
    <View style={styles.credit}>
      <AppText variant="caption" tone="muted">
        {license && !open ? `${credit} · ${license.label}` : credit}
      </AppText>
      {open && source ? (
        <Button label="Abrir a prova oficial" variant="outline" onPress={() => void Linking.openURL(source)} />
      ) : null}
      {open && license ? (
        <Button label={license.label} variant="tonal" size="sm" onPress={() => void Linking.openURL(license.url)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ credit: { gap: Spacing.two } });
