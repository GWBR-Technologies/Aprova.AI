import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { Colors, FocusOutline, MinTouchTarget, Spacing } from '@/constants/theme';

export type ListRowProps = {
  label: string;
  value?: string;
  onPress?: () => void;
  right?: ReactNode;
  tone?: 'default' | 'danger';
  last?: boolean;
};

export function ListRow({ label, value, onPress, right, tone = 'default', last }: ListRowProps) {
  const content = (
    <>
      <AppText tone={tone === 'danger' ? 'error' : 'default'} style={styles.label}>
        {label}
      </AppText>
      {value ? (
        <AppText variant="caption" tone="muted">
          {value}
        </AppText>
      ) : null}
      {right ?? (onPress ? <ChevronRight size={16} color={Colors.inkMuted} strokeWidth={2} /> : null)}
    </>
  );
  const row = [styles.row, !last && styles.divider];
  if (!onPress) return <View style={row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      onPress={onPress}
      style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [
        row,
        pressed && styles.pressed,
        focused && styles.focused,
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: MinTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    backgroundColor: Colors.surfaceRaised,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: Colors.border },
  label: { flex: 1 },
  pressed: { backgroundColor: Colors.primaryTint },
  focused: FocusOutline,
});
