import { Switch } from 'react-native';

import { Colors } from '@/constants/theme';

export type ToggleProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  label: string;
  activeColor?: string;
  disabled?: boolean;
};

export function Toggle({ value, onValueChange, label, activeColor = Colors.primary, disabled = false }: ToggleProps) {
  return (
    <Switch
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: Colors.border, true: activeColor }}
      thumbColor={Colors.surfaceRaised}
    />
  );
}
