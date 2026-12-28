import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { Colors, FocusOutline, MinTouchTarget, Radius, Spacing } from '@/constants/theme';

type Option<T extends string> = { id: T; label: string; badge?: ReactNode };

export type SegmentedProps<T extends string> = {
  options: readonly Option<T>[];
  value: T;
  onChange: (id: T) => void;
};

export function Segmented<T extends string>({ options, value, onChange }: SegmentedProps<T>) {
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {options.map((option) => {
        const active = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.id)}
            style={({ focused }: { pressed: boolean; focused?: boolean }) => [
              styles.option,
              active && styles.active,
              focused && styles.focused,
            ]}
          >
            <AppText variant="label" color={active ? Colors.onPrimary : Colors.inkMuted}>
              {option.label}
            </AppText>
            {option.badge}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', gap: Spacing.one, backgroundColor: Colors.primaryTint, borderRadius: Radius.pill, padding: Spacing.one },
  option: { flex: 1, minHeight: MinTouchTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two, borderRadius: Radius.pill },
  active: { backgroundColor: Colors.primary },
  focused: FocusOutline,
});
