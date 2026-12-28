import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OfflineBanner } from './OfflineBanner';
import { Colors, MaxContentWidth, ScreenPadding, Spacing } from '@/constants/theme';

export type ScreenProps = {
  children: ReactNode;
  /** Cabeçalho fixo acima da rolagem. */
  header?: ReactNode;
  /** Rodapé fixo (por exemplo, o botão principal), na zona de alcance do polegar. */
  footer?: ReactNode;
  /** Desligado, o conteúdo ocupa a altura toda sem rolar (cronômetros, voz). */
  scroll?: boolean;
  background?: string;
  /** Espaço entre os blocos; `0` para telas que controlam as próprias margens. */
  gap?: number;
  /** Reserva a área segura abaixo do rodapé; as abas já a reservam na barra. */
  footerInset?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
};

export function Screen({
  children,
  header,
  footer,
  scroll = true,
  background = Colors.surface,
  gap = Spacing.three,
  footerInset = true,
  contentStyle,
}: ScreenProps) {
  const content = (
    <View style={[styles.column, { gap }, !scroll && styles.fill, contentStyle]}>
      <OfflineBanner />
      {children}
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: background }]} edges={['top', 'left', 'right']}>
      {header}
      {scroll ? (
        <ScrollView
          style={styles.fill}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {content}
        </ScrollView>
      ) : (
        <View style={[styles.fill, styles.scroll]}>{content}</View>
      )}
      {footer ? (
        <SafeAreaView edges={footerInset ? ['bottom'] : []} style={styles.footer}>
          <View style={styles.footerColumn}>{footer}</View>
        </SafeAreaView>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  fill: { flex: 1 },
  scroll: { flexGrow: 1 },
  column: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: ScreenPadding,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.four,
  },
  footer: { borderTopWidth: 1, borderTopColor: Colors.border, backgroundColor: Colors.surface },
  footerColumn: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: ScreenPadding,
    paddingVertical: Spacing.three,
  },
});
