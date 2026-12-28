import { Pressable, StyleSheet, View } from 'react-native';

import type { FeedbackReason } from '@contracts/commands/submit-feedback.command';

import { AppText } from '@/components/AppText';
import { Colors, FocusOutline, MinTouchTarget, Radius, Spacing } from '@/constants/theme';

const reasons: readonly { id: FeedbackReason; label: string }[] = [
  { id: 'answer_key', label: 'O gabarito está errado' },
  { id: 'text', label: 'O texto tem erro' },
  { id: 'image', label: 'Problema na imagem' },
  { id: 'subject', label: 'A matéria ou o assunto está errado' },
  { id: 'other', label: 'Outro problema' },
];

export function ReasonList({ value, onChange }: { value: FeedbackReason | null; onChange: (reason: FeedbackReason) => void }) {
  return (
    <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel="O que está errado">
      {reasons.map((reason) => {
        const checked = value === reason.id;
        return (
          <Pressable
            key={reason.id}
            accessibilityRole="radio"
            accessibilityState={{ checked }}
            accessibilityLabel={reason.label}
            onPress={() => onChange(reason.id)}
            style={({ focused }: { pressed: boolean; focused?: boolean }) => [
              styles.option,
              checked && styles.checked,
              focused && styles.focused,
            ]}
          >
            <View style={[styles.mark, checked && styles.markChecked]}>{checked ? <View style={styles.dot} /> : null}</View>
            <AppText style={styles.label}>{reason.label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: MinTouchTarget,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderWidth: 1.5,
    borderRadius: Radius.md,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceRaised,
  },
  checked: { borderColor: Colors.primary, backgroundColor: Colors.primaryTint },
  focused: FocusOutline,
  mark: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: Colors.inkMuted, alignItems: 'center', justifyContent: 'center' },
  markChecked: { borderColor: Colors.primary },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary },
  label: { flex: 1 },
});
