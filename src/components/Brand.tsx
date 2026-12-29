import { Image, StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { Colors, Fonts, Spacing } from '@/constants/theme';

// A cursiva usa a fonte do sistema e varia entre plataformas; a logo final ainda será vetorizada.
export function Monogram({ size = 56 }: { size?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.mono, { width: size, height: size, borderRadius: size * 0.29 }]}
    >
      <AppText color={Colors.onPrimary} style={{ fontFamily: Fonts.script, fontSize: size * 0.62, lineHeight: size * 0.8 }}>
        A
      </AppText>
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
  mono: { backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  wordmark: { alignItems: 'center', gap: Spacing.two },
  credit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  logo: { width: 20, height: 20, borderRadius: 6 },
});
