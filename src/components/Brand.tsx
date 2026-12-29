import { Image, StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { AppText } from './AppText';
import { MARK_A, MARK_CHECK, MARK_GAP } from './brand-mark';
import { Colors, Spacing } from '@/constants/theme';

// A marca é o mesmo vetor do ícone do app: o “A” cruzado pelo visto do corretor.
export function Monogram({ size = 56 }: { size?: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 1024 1024">
        <Rect width={1024} height={1024} rx={1024 * 0.29} fill={Colors.primary} />
        <Path d={MARK_A} fill={Colors.onPrimary} />
        {MARK_CHECK.map((d) => (
          <Path key={d} d={d} fill={Colors.primary} stroke={Colors.primary} strokeWidth={MARK_GAP} strokeLinejoin="round" />
        ))}
        {MARK_CHECK.map((d) => (
          <Path key={d} d={d} fill={Colors.accent} />
        ))}
      </Svg>
    </View>
  );
}

export function Wordmark({ size = 56 }: { size?: number }) {
  return (
    <View style={styles.wordmark} accessible accessibilityRole="header" accessibilityLabel="Aprova ponto A I">
      <Monogram size={size} />
      <AppText variant="section" color={Colors.primary} accessibilityRole="text">
        Aprova
        {/* O "AI" é texto grande e negrito: o coral escuro passa em 3:1; o coral base não. */}
        <AppText variant="section" color={Colors.accentPressed} accessibilityRole="text">
          .AI
        </AppText>
      </AppText>
    </View>
  );
}

export function DeveloperCredit() {
  return (
    <View style={styles.credit} accessible accessibilityLabel="Desenvolvido por GWBR Technologies">
      <Image source={require('../../assets/images/gwbr-logo.jpg')} style={styles.logo} accessibilityIgnoresInvertColors />
      <AppText variant="tiny" tone="muted">
        Desenvolvido por GWBR Technologies
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wordmark: { alignItems: 'center', gap: Spacing.two },
  credit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  logo: { width: 20, height: 20, borderRadius: 6 },
});
