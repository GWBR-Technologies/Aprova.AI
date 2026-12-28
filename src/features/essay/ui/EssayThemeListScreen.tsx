import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { EssayTheme } from '@contracts/queries/get-essay-theme.query';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ChevronRight, FileText } from '@/components/icons';
import { Colors, Spacing } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { useIsOnline } from '@/hooks/use-is-online';

import type { EssayQuotaModel } from '../queries/essay.mapper';
import { useEssayThemeList } from '../queries/use-essay-themes.query';
import { AccessGate, quotaMessage } from './AccessGate';
import { themeOrigin } from './theme-origin';

const header = <ScreenHeader title="Nova redação" leading="close" />;

export type EssayThemeListScreenProps = { onSelect: (themeId: string) => void };

export function EssayThemeListScreen(props: EssayThemeListScreenProps) {
  const session = useSessionState();
  const online = useIsOnline();
  if (session.status !== 'signedIn') return null;
  // Antes do plano, que também vem do servidor.
  if (!online) {
    return (
      <Screen header={header}>
        <OfflineNotice message="Os temas e o envio de uma redação nova precisam de internet." />
      </Screen>
    );
  }
  return (
    <AccessGate userId={session.userId} header={header}>
      {(quota) => <ThemeList quota={quota} {...props} />}
    </AccessGate>
  );
}

function ThemeList({ quota, onSelect }: EssayThemeListScreenProps & { quota: EssayQuotaModel }) {
  const themes = useEssayThemeList();

  return (
    <Screen header={header}>
      <AppText tone="muted">{quotaMessage(quota)}</AppText>
      <AppText variant="subsection">Escolha o tema</AppText>
      <AppText variant="caption" tone="muted">
        Os temas vêm de provas anteriores. Por enquanto, a correção aceita os do Enem.
      </AppText>

      {themes.isPending ? (
        <ActivityIndicator accessibilityLabel="Carregando os temas" />
      ) : themes.isError ? (
        <Banner tone="error" announce message="Não foi possível carregar os temas. Verifique a conexão e tente de novo.">
          <Button label="Tentar de novo" variant="outline" onPress={() => void themes.refetch()} />
        </Banner>
      ) : themes.data.items.length === 0 ? (
        <EmptyState icon={FileText} title="Nenhum tema publicado" message="Os temas vão aparecer aqui quando forem publicados." />
      ) : (
        <View style={styles.list}>
          {themes.data.items.map((theme) => (
            <ThemeCard key={theme.themeId} theme={theme} onSelect={onSelect} />
          ))}
        </View>
      )}

      <AppText variant="caption" tone="muted">
        A correção é feita por IA e traz uma nota estimada. Não substitui a nota oficial da prova.
      </AppText>
    </Screen>
  );
}

function ThemeCard({ theme, onSelect }: { theme: EssayTheme; onSelect: (themeId: string) => void }) {
  return (
    <Card onPress={() => onSelect(theme.themeId)} accessibilityLabel={`${theme.title}. ${themeOrigin(theme)}`}>
      <View style={styles.row}>
        <View style={styles.text}>
          <AppText variant="bodyStrong">{theme.title}</AppText>
          <AppText variant="caption" tone="muted">
            {themeOrigin(theme)}
          </AppText>
        </View>
        <ChevronRight size={16} color={Colors.inkMuted} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: Spacing.one },
});
