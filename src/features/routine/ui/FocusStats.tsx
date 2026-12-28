import { StyleSheet, View } from 'react-native';

import type { FocusMethod } from '@contracts/commands/record-routine-progress.command';

import { AppText } from '@/components/AppText';
import { Colors, Spacing } from '@/constants/theme';

import { formatDuration } from '../queries/focus-summary';
import { useFocusSummary } from '../queries/use-focus-summary.query';

/** Totais de hoje do método, informados pelo servidor. */
export function FocusStats({ userId, method, unit }: { userId: string; method: FocusMethod; unit: string }) {
  const summary = useFocusSummary(userId);
  const totals = summary.data?.byMethod[method];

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
    <View style={styles.stats}>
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
  stat: { alignItems: 'center' },
});
