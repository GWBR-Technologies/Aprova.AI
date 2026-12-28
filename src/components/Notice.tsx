import { StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { Colors, ScreenPadding, Spacing } from '@/constants/theme';

// Ressalva de IA: nenhuma resposta de IA aparece sem ela.
export function Notice({ text }: { text: string }) {
  return (
    <View style={styles.bar} accessibilityRole="alert">
      <AppText variant="tiny" tone="warning" align="center">
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: Colors.warningTint, paddingVertical: Spacing.two, paddingHorizontal: ScreenPadding },
});
