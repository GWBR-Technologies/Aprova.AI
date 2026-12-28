import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { blocksText, ContentBlocks, type Block, type BlockImages } from './ContentBlocks';
import { Check, X } from './icons';
import { Colors, Radius } from '@/constants/theme';

export type QuestionOptionsProps<T extends string> = {
  options: { id: T; content: Block[] }[];
  selected: T | null;
  /** Presente quando a resposta já pode ser mostrada; a partir daí não se troca mais. */
  correct?: T | null;
  images: BlockImages;
  onSelect: (id: T) => void;
};

export function QuestionOptions<T extends string>({ options, selected, correct = null, images, onSelect }: QuestionOptionsProps<T>) {
  const revealed = correct !== null;
  return (
    <View style={styles.options} accessibilityRole="radiogroup">
      {options.map((option) => {
        const chosen = selected === option.id;
        const right = revealed && option.id === correct;
        const wrong = revealed && chosen && option.id !== correct;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen, disabled: revealed }}
            accessibilityLabel={`Alternativa ${option.id}: ${blocksText(option.content)}${right ? '. Correta' : ''}${wrong ? '. Incorreta' : ''}`}
            disabled={revealed}
            onPress={() => onSelect(option.id)}
            style={[styles.option, chosen && styles.selected, right && styles.right, wrong && styles.wrong]}
          >
            <View style={[styles.letter, chosen && styles.letterSelected, right && styles.letterRight, wrong && styles.letterWrong]}>
              {right ? (
                <Check size={14} color={Colors.onPrimary} strokeWidth={3} />
              ) : wrong ? (
                <X size={14} color={Colors.onPrimary} strokeWidth={3} />
              ) : (
                <AppText variant="label" color={chosen ? Colors.onPrimary : Colors.inkMuted}>
                  {option.id}
                </AppText>
              )}
            </View>
            <View style={styles.content}>
              <ContentBlocks blocks={option.content} images={images} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  options: { gap: 10 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, padding: 12, borderRadius: Radius.lg - 4, borderWidth: 1.5, borderColor: Colors.border, backgroundColor: Colors.surfaceRaised },
  selected: { borderColor: Colors.primary, backgroundColor: Colors.primaryTint },
  right: { borderColor: Colors.success, backgroundColor: Colors.successTint },
  wrong: { borderColor: Colors.error, backgroundColor: Colors.errorTint },
  letter: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.neutralTint, alignItems: 'center', justifyContent: 'center' },
  letterSelected: { backgroundColor: Colors.primary },
  letterRight: { backgroundColor: Colors.successText },
  letterWrong: { backgroundColor: Colors.errorText },
  content: { flex: 1 },
});
