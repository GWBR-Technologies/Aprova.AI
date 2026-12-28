import { StyleSheet, View } from 'react-native';

import type { FocusMethod } from '@contracts/commands/record-routine-progress.command';

import { AppText } from '@/components/AppText';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Colors, Spacing } from '@/constants/theme';
import { useIsOnline } from '@/hooks/use-is-online';
import { useLargeText } from '@/hooks/use-large-text';
import { formatDuration } from '@/hooks/format-duration';

import { useFocusSummary } from '../queries/use-focus-summary.query';

/** Totais de hoje do método, informados pelo servidor. */
export function FocusStats({ userId, method, unit }: { userId: string; method: FocusMethod; unit: string }) {
  const summary = useFocusSummary(userId);
  const online = useIsOnline();
  const large = useLargeText();
  const totals = summary.data?.byMethod[method];

  // Os totais vêm do servidor: sem conexão, a sessão continua sendo salva no aparelho.
  if (!online) return <OfflineNotice message="Os totais de hoje aparecem com internet." />;

  if (!totals && summary.isError) {
    return (
      <AppText variant="tiny" tone="muted" align="center">
        Não foi possível carregar o resumo de hoje. As sessões continuam sendo salvas.
      </AppText>
    );
  }

  const stats = [
    { value: totals ? String(totals.sessions) : '—', label: `${unit} hoje` },
    { value: totals ? formatDuration(totals.focusSeconds) : '—', label: 'foco hoje' },
    { value: totals ? formatDuration(totals.longestFocusSeconds) : '—', label: 'maior sessão' },
  ];

  return (
    <View style={[styles.stats, large && styles.stacked]}>
      {stats.map((stat) => (
        <View key={stat.label} style={styles.stat} accessible accessibilityLabel={`${stat.value} ${stat.label}`}>
          <AppText variant="bodyStrong">{stat.value}</AppText>
          <AppText variant="tiny" tone="muted">
            {stat.label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.four, paddingTop: Spacing.three, borderTopWidth: 1, borderTopColor: Colors.border },
  stacked: { flexDirection: 'column', alignItems: 'center', gap: Spacing.two },
  stat: { alignItems: 'center' },
});
