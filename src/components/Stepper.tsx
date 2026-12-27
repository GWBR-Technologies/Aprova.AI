import { Minus, Plus, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { Colors, FocusOutline, MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export type StepperProps = {
  value: string;
  label: string;
  onIncrement: () => void;
  onDecrement: () => void;
  large?: boolean;
};

function Step({ icon: Icon, label, onPress, size }: { icon: LucideIcon; label: string; onPress: () => void; size: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ focused }: { pressed: boolean; focused?: boolean }) => [styles.target, focused && styles.focused]}
    >
      <View style={[styles.face, { width: size, height: size }]}>
        <Icon size={16} color={Colors.primary} strokeWidth={2.4} />
      </View>
    </Pressable>
  );
}

export function Stepper({ value, label, onIncrement, onDecrement, large }: StepperProps) {
  const size = large ? 40 : 34;
  return (
    <View style={styles.row}>
      <Step icon={Minus} label={`Diminuir ${label}`} onPress={onDecrement} size={size} />
      <AppText
        variant={large ? 'display' : 'bodyStrong'}
        style={styles.value}
        align="center"
        accessibilityLabel={`${label}: ${value}`}
        accessibilityLiveRegion="polite"
      >
        {value}
      </AppText>
      <Step icon={Plus} label={`Aumentar ${label}`} onPress={onIncrement} size={size} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  target: { minWidth: MinTouchTarget, minHeight: MinTouchTarget, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill },
  face: { borderRadius: Radius.pill, backgroundColor: Colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  value: { minWidth: 58 },
  focused: FocusOutline,
});
