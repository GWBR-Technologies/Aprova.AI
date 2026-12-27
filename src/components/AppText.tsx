import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { Colors, Fonts, Typography, type TypographyVariant } from '@/constants/theme';

type Tone =
  | 'default'
  | 'muted'
  | 'primary'
  | 'accent'
  | 'success'
  | 'warning'
  | 'error'
  | 'onPrimary'
  | 'onPrimaryMuted';

const toneColor: Record<Tone, string> = {
  default: Colors.ink,
  muted: Colors.inkMuted,
  primary: Colors.primary,
  accent: Colors.accentText,
  success: Colors.successText,
  warning: Colors.warningText,
  error: Colors.errorText,
  onPrimary: Colors.onPrimary,
  onPrimaryMuted: Colors.onPrimaryMuted,
};

const HEADINGS: readonly TypographyVariant[] = ['title', 'section', 'screenTitle', 'subsection'];

export type AppTextProps = TextProps & {
  variant?: TypographyVariant;
  tone?: Tone;
  /** Cor fora dos tons semânticos (sempre um token de `theme.ts`). */
  color?: string;
  align?: TextStyle['textAlign'];
};

// `allowFontScaling` fica no padrão (ligado): o layout precisa suportar texto ampliado.
export function AppText({
  variant = 'body',
  tone = 'default',
  color,
  align,
  style,
  accessibilityRole,
  ...rest
}: AppTextProps) {
  const isHeading = HEADINGS.includes(variant);
  return (
    <Text
      {...rest}
      accessibilityRole={accessibilityRole ?? (isHeading ? 'header' : undefined)}
      style={[
        styles.base,
        Typography[variant],
        { color: color ?? toneColor[tone] },
        isHeading && styles.heading,
        align ? { textAlign: align } : null,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  base: { fontFamily: Fonts.body },
  heading: { fontFamily: Fonts.heading },
});
