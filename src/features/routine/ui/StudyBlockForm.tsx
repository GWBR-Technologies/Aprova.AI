import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import type { StudyBlock } from '@contracts/queries/get-study-schedule.query';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { FilterPills } from '@/components/FilterPills';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Stepper } from '@/components/Stepper';
import { Colors, Radius, Spacing, Typography, Vestibulares, type VestibularId } from '@/constants/theme';

import { formatDuration } from '../queries/focus-summary';
import { toggleWeekday, WeekdayPicker } from './WeekdayPicker';

const STEP_MINUTES = 15;
const DAY_MINUTES = 24 * 60;
const TITLE_MAX = 120;

const exams = (Object.keys(Vestibulares) as VestibularId[]).map((id) => ({ id, label: Vestibulares[id].label }));

function shiftTime(time: string, minutes: number): string {
  const [hour, minute] = time.split(':').map(Number);
  const total = (hour * 60 + minute + minutes + DAY_MINUTES) % DAY_MINUTES;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export type StudyBlockFormProps = {
  initial: StudyBlock;
  isNew: boolean;
  onDone: (block: StudyBlock) => void;
  onRemove: () => void;
  onCancel: () => void;
};

export function StudyBlockForm({ initial, isNew, onDone, onRemove, onCancel }: StudyBlockFormProps) {
  const [block, setBlock] = useState(initial);
  const change = (patch: Partial<StudyBlock>) => setBlock((current) => ({ ...current, ...patch }));
  const missing = !block.title.trim() ? 'Dê um nome ao bloco.' : block.weekdays.length === 0 ? 'Escolha pelo menos um dia.' : null;

  return (
    <Screen
      header={<ScreenHeader title={isNew ? 'Novo bloco' : 'Editar bloco'} onBack={onCancel} />}
      footer={
        <Button
          label="Concluir bloco"
          variant="accent"
          disabled={missing !== null}
          disabledReason={missing ?? undefined}
          onPress={() => onDone({ ...block, title: block.title.trim() })}
        />
      }
    >
      <View style={styles.field}>
        <AppText variant="bodyStrong">O que estudar</AppText>
        <TextInput
          accessibilityLabel="O que estudar"
          value={block.title}
          onChangeText={(title) => change({ title })}
          maxLength={TITLE_MAX}
          placeholder="Ex.: Matemática · Funções"
          placeholderTextColor={Colors.inkMuted}
          style={styles.input}
        />
      </View>
      <View style={styles.row}>
        <AppText variant="bodyStrong">Horário</AppText>
        <Stepper
          label="Horário"
          value={block.startTime}
          onDecrement={() => change({ startTime: shiftTime(block.startTime, -STEP_MINUTES) })}
          onIncrement={() => change({ startTime: shiftTime(block.startTime, STEP_MINUTES) })}
        />
      </View>
      <View style={styles.row}>
        <AppText variant="bodyStrong">Duração</AppText>
        <Stepper
          label="Duração"
          value={formatDuration(block.durationMinutes * 60)}
          onDecrement={() => change({ durationMinutes: Math.max(STEP_MINUTES, block.durationMinutes - STEP_MINUTES) })}
          onIncrement={() => change({ durationMinutes: Math.min(DAY_MINUTES, block.durationMinutes + STEP_MINUTES) })}
        />
      </View>
      <View style={styles.field}>
        <AppText variant="bodyStrong">Dias</AppText>
        <WeekdayPicker value={block.weekdays} onToggle={(day) => change({ weekdays: toggleWeekday(block.weekdays, day) })} />
      </View>
      <View style={styles.field}>
        <AppText variant="bodyStrong">Vestibular</AppText>
        <FilterPills options={exams} value={block.exam} onChange={(exam) => change({ exam })} />
      </View>
      {isNew ? null : <Button label="Remover bloco" variant="outline" onPress={onRemove} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  input: {
    ...Typography.body,
    padding: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.md,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceRaised,
    color: Colors.ink,
  },
});
