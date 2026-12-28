import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Colors, FocusOutline, MinTouchTarget, Radius } from '@/constants/theme';

export type IconButtonProps = {
  icon: LucideIcon;
  /** Obrigatório: o ícone sozinho não tem nome para o leitor de tela. */
  accessibilityLabel: string;
  onPress: () => void;
  /** `plain` sem fundo; `overlay` sobre superfícies escuras. */
  variant?: 'boxed' | 'plain' | 'overlay';
  color?: string;
};

// Desenho de 36 pt dentro de um alvo de 44 pt (iOS) ou 48 dp (Android).
export function IconButton({ icon: Icon, accessibilityLabel, onPress, variant = 'boxed', color = Colors.ink }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [
        styles.target,
        pressed && styles.pressed,
        focused && styles.focused,
      ]}
    >
      <View style={[styles.face, variant === 'boxed' && styles.boxed, variant === 'overlay' && styles.overlay]}>
        <Icon size={18} color={color} strokeWidth={2} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { width: MinTouchTarget, height: MinTouchTarget, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md },
  face: { width: 36, height: 36, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  boxed: { backgroundColor: Colors.surfaceRaised, borderWidth: 1, borderColor: Colors.border },
  overlay: { backgroundColor: Colors.onPrimaryOverlay },
  pressed: { opacity: 0.7 },
  focused: FocusOutline,
});
