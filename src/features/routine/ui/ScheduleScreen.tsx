import { useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { StudyBlock, Weekday } from '@contracts/queries/get-study-schedule.query';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ListRow } from '@/components/ListRow';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Calendar, Plus } from '@/components/icons';
import { Colors, Radius, Vestibulares } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { useStudyProfile } from '@/core/study/profile';

import { saveStudySchedule } from '../commands/save-study-schedule.command';
import { formatDuration } from '../queries/focus-summary';
import { useStudySchedule } from '../queries/use-study-schedule.query';
import { StudyBlockForm } from './StudyBlockForm';
import { toggleWeekday, WeekdayPicker, WEEKDAYS } from './WeekdayPicker';

/** Limite do contrato. */
const MAX_BLOCKS = 100;

type Draft = { weekdays: Weekday[]; blocks: StudyBlock[] };

function describe(block: StudyBlock): string {
  const days = block.weekdays.length === 7 ? 'todos os dias' : WEEKDAYS.filter(({ day }) => block.weekdays.includes(day)).map(({ short }) => short).join(', ');
  return `${days} · ${block.startTime} · ${formatDuration(block.durationMinutes * 60)}`;
}

export function ScheduleScreen() {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Schedule userId={session.userId} />;
}

function Schedule({ userId }: { userId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const schedule = useStudySchedule(userId);
  const profile = useStudyProfile(userId);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<{ block: StudyBlock; isNew: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const header = <ScreenHeader title="Cronograma de estudo" icon={Calendar} />;
  const data = draft ?? schedule.data;

  // Salvar substitui o cronograma inteiro: sem ter carregado o que existe, não há o que editar.
  if (!data) {
    return (
      <Screen header={header}>
        {schedule.isError ? (
          <Banner tone="error" announce message="Não foi possível carregar seu cronograma. Verifique a conexão e tente de novo.">
            <Button label="Tentar de novo" variant="outline" onPress={() => void schedule.refetch()} />
          </Banner>
        ) : schedule.fetchStatus === 'paused' ? (
          <AppText tone="muted">Sem conexão. Seu cronograma aparece quando houver internet.</AppText>
        ) : (
          <ActivityIndicator accessibilityLabel="Carregando seu cronograma" />
        )}
      </Screen>
    );
  }

  const change = (patch: Partial<Draft>) => setDraft({ weekdays: data.weekdays, blocks: data.blocks, ...patch });

  if (editing) {
    return (
      <StudyBlockForm
        initial={editing.block}
        isNew={editing.isNew}
        onCancel={() => setEditing(null)}
        onDone={(block) => {
          change({
            blocks: editing.isNew ? [...data.blocks, block] : data.blocks.map((other) => (other.blockId === block.blockId ? block : other)),
          });
          setEditing(null);
        }}
        onRemove={() => {
          change({ blocks: data.blocks.filter((other) => other.blockId !== editing.block.blockId) });
          setEditing(null);
        }}
      />
    );
  }

  const add = () =>
    setEditing({
      isNew: true,
      block: {
        blockId: Crypto.randomUUID(),
        title: '',
        startTime: '18:00',
        durationMinutes: 30,
        weekdays: data.weekdays,
        exam: profile.data?.targetExam ?? 'outros',
      },
    });

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    setFailed(false);
    try {
      const delivery = await saveStudySchedule(queryClient, userId, draft);
      if (delivery !== 'failed') return router.back();
    } catch {
      // Sem conseguir gravar no aparelho, o aluno tenta de novo.
    }
    setSaving(false);
    setFailed(true);
  };

  return (
    <Screen
      gap={0}
      header={header}
      footer={<Button label="Salvar cronograma" variant="accent" disabled={!draft} loading={saving} onPress={() => void save()} />}
    >
      <AppText tone="muted" style={styles.lead}>
        Escolha os dias da semana em que você costuma estudar.
      </AppText>

      <View style={styles.days}>
        <WeekdayPicker value={data.weekdays} onToggle={(day) => change({ weekdays: toggleWeekday(data.weekdays, day) })} />
      </View>

      <View style={styles.sectionRow}>
        <AppText variant="subsection">Blocos de estudo</AppText>
        {data.blocks.length < MAX_BLOCKS ? (
          <Button size="sm" variant="tonal" icon={Plus} label="Adicionar" accessibilityLabel="Adicionar bloco" onPress={add} />
        ) : null}
      </View>

      <View style={styles.list}>
        {data.blocks.length === 0 ? <AppText tone="muted">Você ainda não tem blocos de estudo.</AppText> : null}
        {data.blocks.map((block) => (
          <Card
            key={block.blockId}
            padding={13}
            onPress={() => setEditing({ block, isNew: false })}
            accessibilityLabel={`Editar ${block.title}, ${describe(block)}`}
          >
            <View style={styles.row}>
              <View style={[styles.marker, { backgroundColor: Vestibulares[block.exam].color }]} />
              <View style={styles.flex}>
                <AppText variant="bodyStrong">{block.title}</AppText>
                <AppText variant="caption" tone="muted">
                  {describe(block)}
                </AppText>
              </View>
            </View>
          </Card>
        ))}
      </View>
      <View style={styles.reminders}>
        <ListRow label="Lembretes e avisos" onPress={() => router.push('/avisos')} last />
      </View>
      {failed ? (
        <View style={styles.error}>
          <Banner tone="error" announce message="Não foi possível salvar o cronograma. Tente de novo." />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  lead: { marginBottom: 18 },
  days: { marginBottom: 24 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  list: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  marker: { width: 10, height: 10, borderRadius: 5 },
  reminders: { marginTop: 24, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden' },
  error: { marginTop: 16 },
});
