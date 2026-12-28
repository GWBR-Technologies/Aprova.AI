import { Pressable, StyleSheet, View } from 'react-native';

import type { Weekday } from '@contracts/queries/get-study-schedule.query';

import { AppText } from '@/components/AppText';
import { Colors, FocusOutline, MinTouchTarget, Radius } from '@/constants/theme';

/** Na ordem de `Date.getDay()`: 0 é domingo. */
export const WEEKDAYS: readonly { day: Weekday; initial: string; name: string; short: string }[] = [
  { day: 0, initial: 'D', name: 'Domingo', short: 'dom' },
  { day: 1, initial: 'S', name: 'Segunda', short: 'seg' },
  { day: 2, initial: 'T', name: 'Terça', short: 'ter' },
  { day: 3, initial: 'Q', name: 'Quarta', short: 'qua' },
  { day: 4, initial: 'Q', name: 'Quinta', short: 'qui' },
  { day: 5, initial: 'S', name: 'Sexta', short: 'sex' },
  { day: 6, initial: 'S', name: 'Sábado', short: 'sáb' },
];

export function toggleWeekday(days: readonly Weekday[], day: Weekday): Weekday[] {
  return days.includes(day) ? days.filter((other) => other !== day) : [...days, day].sort((a, b) => a - b);
}

export function WeekdayPicker({ value, onToggle }: { value: readonly Weekday[]; onToggle: (day: Weekday) => void }) {
  return (
    <View style={styles.days}>
      {WEEKDAYS.map(({ day, initial, name }) => {
        const on = value.includes(day);
        return (
          <Pressable
            key={day}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={name}
            onPress={() => onToggle(day)}
            style={({ focused }: { pressed: boolean; focused?: boolean }) => [
              styles.day,
              on ? styles.dayOn : styles.dayOff,
              focused && styles.focused,
            ]}
          >
            <AppText variant="label" color={on ? Colors.onPrimary : Colors.inkMuted}>
              {initial}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: 'row', gap: 7 },
  day: { flex: 1, minHeight: MinTouchTarget, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md, borderWidth: 1 },
  dayOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  dayOff: { backgroundColor: Colors.surfaceRaised, borderColor: Colors.border },
  focused: FocusOutline,
});
