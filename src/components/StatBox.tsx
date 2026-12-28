import { StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { Colors, Radius, Spacing } from '@/constants/theme';

export type StatBoxProps = { value: string; label: string; valueColor?: string };

export function StatBox({ value, label, valueColor = Colors.ink }: StatBoxProps) {
  return (
    <View style={styles.box} accessible accessibilityLabel={`${value} ${label}`}>
      <AppText variant="number" color={valueColor} align="center">
        {value}
      </AppText>
      <AppText variant="tiny" tone="muted" align="center">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.half,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.one,
    backgroundColor: Colors.surfaceRaised,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
  },
});
