import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { Colors, FocusOutline, MinTouchTarget, Radius, Spacing } from '@/constants/theme';

type Option<T extends string> = { id: T; label: string };

export type FilterPillsProps<T extends string> = {
  options: readonly Option<T>[];
  /** `null` enquanto nada foi escolhido. */
  value: T | null;
  onChange: (id: T) => void;
};

// Largura pelo conteúdo, em linha rolável; nunca botões de largura igual.
export function FilterPills<T extends string>({ options, value, onChange }: FilterPillsProps<T>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.row}
      accessibilityRole="tablist"
    >
      {options.map((option) => {
        const active = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.id)}
            style={({ focused }: { pressed: boolean; focused?: boolean }) => [styles.target, focused && styles.focused]}
          >
            <View style={[styles.pill, active ? styles.active : styles.inactive]}>
              <AppText variant="label" color={active ? Colors.onPrimary : Colors.ink}>
                {option.label}
              </AppText>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  row: { gap: Spacing.two, paddingRight: Spacing.two },
  target: { minHeight: MinTouchTarget, minWidth: MinTouchTarget, justifyContent: 'center', borderRadius: Radius.pill },
  pill: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: Radius.pill, borderWidth: 1, alignItems: 'center' },
  active: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  inactive: { backgroundColor: Colors.surfaceRaised, borderColor: Colors.border },
  focused: FocusOutline,
});
