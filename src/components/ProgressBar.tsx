import { View } from 'react-native';

import { Colors, Radius } from '@/constants/theme';

export type ProgressBarProps = { value: number; color?: string; height?: number; label?: string };

export function ProgressBar({ value, color = Colors.primary, height = 8, label }: ProgressBarProps) {
  const clamped = Math.min(1, Math.max(0, value));
  return (
    <View
      // Sem nome, é só o desenho de um número que o texto ao lado já diz.
      accessible={label !== undefined}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={{ height, borderRadius: Radius.pill, backgroundColor: Colors.border, overflow: 'hidden' }}
    >
      <View style={{ width: `${clamped * 100}%`, height: '100%', borderRadius: Radius.pill, backgroundColor: color }} />
    </View>
  );
}
