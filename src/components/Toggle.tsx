import { Switch } from 'react-native';

import { Colors } from '@/constants/theme';

export type ToggleProps = { value: boolean; onValueChange: (value: boolean) => void; label: string; activeColor?: string };

export function Toggle({ value, onValueChange, label, activeColor = Colors.primary }: ToggleProps) {
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: Colors.border, true: activeColor }}
      thumbColor={Colors.surfaceRaised}
    />
  );
}
