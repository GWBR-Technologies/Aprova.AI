import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { Colors, Radius, Spacing } from '@/constants/theme';

type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'accent' | 'error' | 'onDark';

export type ChipProps = {
  label: string;
  tone?: Tone;
  icon?: LucideIcon;
  color?: string;
  background?: string;
  /** Centraliza a etiqueta no contêiner (cronômetros). */
  centered?: boolean;
};

const tones: Record<Tone, { background: string; text: string }> = {
  neutral: { background: Colors.neutralTint, text: Colors.inkMuted },
  primary: { background: Colors.primaryTint, text: Colors.primary },
  success: { background: Colors.successTint, text: Colors.successText },
  warning: { background: Colors.warningTint, text: Colors.warningText },
  accent: { background: Colors.accentTint, text: Colors.accentText },
  error: { background: Colors.errorTint, text: Colors.errorText },
  onDark: { background: Colors.onPrimaryOverlay, text: Colors.onPrimary },
};

export function Chip({ label, tone = 'neutral', icon: Icon, color, background, centered = false }: ChipProps) {
  const text = color ?? tones[tone].text;
  return (
    <View style={[styles.chip, centered && styles.centered, { backgroundColor: background ?? tones[tone].background }]}>
      {Icon ? <Icon size={12} color={text} strokeWidth={2} /> : null}
      <AppText variant="tag" color={text}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    alignSelf: 'flex-start',
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.pill,
  },
  centered: { alignSelf: 'center' },
});
