import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Flame } from '@/components/icons';
import { Colors } from '@/constants/theme';

export type StreakDay = { key: string; label: string; studied: boolean; today: boolean };

export function StreakCard({ title, hint, days }: { title: string; hint: string; days: StreakDay[] }) {
  return (
    <Card tone="primary" padding={18}>
      <View style={styles.head}>
        <Flame size={22} color={Colors.accent} fill={Colors.accent} strokeWidth={1.8} />
        <View style={styles.flex}>
          <AppText variant="subsection" color={Colors.onPrimary} style={styles.title}>
            {title}
          </AppText>
          <AppText variant="tiny" color={Colors.onPrimaryMuted}>
            {hint}
          </AppText>
        </View>
      </View>
      <View style={styles.week}>
        {days.map(({ key, label, studied, today }) => (
          <View key={key} style={styles.day} accessible accessibilityLabel={`${label}, ${studied ? 'estudou' : today ? 'hoje' : 'sem estudo'}`}>
            <AppText variant="tiny" color={Colors.onPrimaryMuted}>
              {label}
            </AppText>
            <View style={[styles.dot, studied && styles.dotDone, today && !studied && styles.dotToday]} />
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  title: { fontSize: 17, lineHeight: 22 },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { flex: 1, alignItems: 'center', gap: 6 },
  dot: { width: 26, height: 26, borderRadius: 13, backgroundColor: Colors.onPrimaryOverlay },
  dotDone: { backgroundColor: Colors.onPrimary },
  dotToday: { backgroundColor: 'transparent', borderWidth: 2, borderColor: Colors.accent },
});
