import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { IconButton } from './IconButton';
import { IconChip } from './IconChip';
import { ChevronLeft, X, type LucideIcon } from './icons';
import { ScreenPadding, Spacing } from '@/constants/theme';

export type ScreenHeaderProps = {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  leading?: 'back' | 'close' | 'none';
  right?: ReactNode;
  /** Substitui o retorno padrão do roteador. */
  onBack?: () => void;
};

export function ScreenHeader({ title, subtitle, icon, leading = 'back', right, onBack }: ScreenHeaderProps) {
  const router = useRouter();

  return (
    <View style={styles.row}>
      {leading !== 'none' ? (
        <IconButton
          icon={leading === 'close' ? X : ChevronLeft}
          accessibilityLabel={leading === 'close' ? 'Fechar' : 'Voltar'}
          // Aberta por link direto, não há tela anterior: volta para o Início.
          onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
        />
      ) : null}
      {icon ? <IconChip icon={icon} /> : null}
      <View style={styles.titles}>
        {subtitle ? (
          <AppText variant="tiny" tone="muted">
            {subtitle}
          </AppText>
        ) : null}
        <AppText variant="screenTitle" numberOfLines={2} maxFontSizeMultiplier={1.6}>
          {title}
        </AppText>
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 56,
    paddingHorizontal: ScreenPadding,
    paddingTop: Spacing.two,
  },
  titles: { flex: 1 },
});
