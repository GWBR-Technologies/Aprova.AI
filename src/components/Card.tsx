import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Colors, FocusOutline, Radius, Spacing } from '@/constants/theme';

type Tone = 'default' | 'primary' | 'accent' | 'success';

export type CardProps = {
  children: ReactNode;
  tone?: Tone;
  padding?: number;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

const tones: Record<Tone, { background: string; border: string }> = {
  default: { background: Colors.surfaceRaised, border: Colors.border },
  primary: { background: Colors.primary, border: Colors.primary },
  accent: { background: Colors.accentTint, border: Colors.accentBorder },
  success: { background: Colors.successTint, border: Colors.successBorder },
};

export function Card({ children, tone = 'default', padding = Spacing.three, onPress, accessibilityLabel, style }: CardProps) {
  const base: StyleProp<ViewStyle> = [
    styles.card,
    { backgroundColor: tones[tone].background, borderColor: tones[tone].border, padding },
    style,
  ];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [
        base,
        pressed && styles.pressed,
        focused && styles.focused,
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1 },
  pressed: { opacity: 0.85 },
  focused: FocusOutline,
});
