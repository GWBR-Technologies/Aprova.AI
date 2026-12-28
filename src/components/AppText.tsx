import { Text, type TextProps, type TextStyle } from 'react-native';

import { Colors, Typography, type TypographyVariant } from '@/constants/theme';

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
// Números que já são grandes crescem menos: em dobro, não cabem no anel nem na linha.
const SCALE_CAPS: Partial<Record<TypographyVariant, number>> = { display: 1.3, timer: 1.3 };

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
      maxFontSizeMultiplier={SCALE_CAPS[variant]}
      {...rest}
      accessibilityRole={accessibilityRole ?? (isHeading ? 'header' : undefined)}
      style={[
        Typography[variant],
        { color: color ?? toneColor[tone] },
        align ? { textAlign: align } : null,
        style,
      ]}
    />
  );
}
