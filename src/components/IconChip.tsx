import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { Colors, Radius } from '@/constants/theme';

export type IconChipProps = {
  icon: LucideIcon;
  size?: number;
  background?: string;
  color?: string;
};

export function IconChip({ icon: Icon, size = 34, background = Colors.primaryTint, color = Colors.primary }: IconChipProps) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: Radius.md, backgroundColor: background, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon size={Math.round(size * 0.5)} color={color} strokeWidth={1.8} />
    </View>
  );
}
