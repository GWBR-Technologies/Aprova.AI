import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { Colors, FocusOutline, MinTouchTarget, Radius, Spacing } from '@/constants/theme';

type Variant = 'primary' | 'accent' | 'outline' | 'tonal' | 'success';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  /** `sm` desenha uma pílula baixa, mas mantém o alvo de toque mínimo. */
  size?: 'lg' | 'sm';
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  /** Motivo do bloqueio em texto, exibido abaixo do botão e lido por leitores de tela. */
  disabledReason?: string;
  /** Nome acessível quando o rótulo visível não basta (por exemplo, "Ouvir a pergunta"). */
  accessibilityLabel?: string;
};

const palette: Record<Variant, { background: string; pressed: string; text: string; border: string }> = {
  primary: { background: Colors.primary, pressed: Colors.primaryPressed, text: Colors.onPrimary, border: Colors.primary },
  // Texto escuro sobre o coral: o branco não atinge 4,5:1 (ver theme.test.ts).
  accent: { background: Colors.accent, pressed: Colors.accentPressed, text: Colors.onAccent, border: Colors.accent },
  outline: { background: 'transparent', pressed: Colors.primaryTint, text: Colors.primary, border: Colors.primary },
  tonal: { background: Colors.primaryTint, pressed: Colors.border, text: Colors.primary, border: Colors.primaryTint },
  // O verde base com texto branco tem 4,1:1; o de texto passa em AA.
  success: { background: Colors.successText, pressed: Colors.successText, text: Colors.onPrimary, border: Colors.successText },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon: Icon,
  loading = false,
  disabled = false,
  disabledReason,
  accessibilityLabel,
}: ButtonProps) {
  const blocked = disabled || loading;
  const colors = palette[variant];
  const small = size === 'sm';
  const textColor = disabled ? Colors.inkMuted : colors.text;

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={disabled ? disabledReason : undefined}
        accessibilityState={{ disabled: blocked, busy: loading }}
        // Sem duplo toque: enquanto carrega, o toque é ignorado.
        onPress={blocked ? undefined : onPress}
        style={({ focused }: { pressed: boolean; focused?: boolean }) => [styles.target, focused && styles.focused]}
      >
        {({ pressed }) => (
          <View
            style={[
              styles.base,
              small ? styles.small : styles.large,
              {
                backgroundColor: disabled ? Colors.disabledSurface : pressed ? colors.pressed : colors.background,
                borderColor: disabled ? Colors.border : colors.border,
              },
            ]}
          >
            {loading ? (
              <ActivityIndicator color={colors.text} />
            ) : (
              <>
                {Icon ? <Icon size={small ? 14 : 18} color={textColor} strokeWidth={2} /> : null}
                <AppText variant={small ? 'label' : 'button'} color={textColor} align="center">
                  {label}
                </AppText>
              </>
            )}
          </View>
        )}
      </Pressable>
      {disabled && disabledReason ? (
        <AppText variant="caption" tone="muted" style={styles.reason}>
          {disabledReason}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  target: { minHeight: MinTouchTarget, justifyContent: 'center', borderRadius: Radius.md },
  base: {
    flexDirection: 'row',
    gap: Spacing.two,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  large: { minHeight: MinTouchTarget, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, borderRadius: Radius.md },
  small: { minHeight: 36, paddingHorizontal: Spacing.three, paddingVertical: Spacing.one, borderRadius: Radius.pill },
  focused: FocusOutline,
  reason: { marginTop: Spacing.two, textAlign: 'center' },
});
