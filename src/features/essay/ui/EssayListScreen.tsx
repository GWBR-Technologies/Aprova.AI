import { useFocusEffect } from 'expo-router';
import { ChevronRight, FileText, Plus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Colors, Spacing } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { listOutbox } from '@/core/outbox/instance';
import type { OutboxRow } from '@/core/outbox/outbox';
import { formatDayMonth } from '@/hooks/format-day-month';

import { useEssayScreenState } from '../queries/use-essay.query';
import { stateMessage, failureCopy } from './essay-messages';
import { EssayEvolutionPreview } from './EssayEvolutionPreview';

export type EssayListScreenProps = {
  onNewEssay: () => void;
  onOpenEssay: (essayId: string) => void;
  /** Acrescenta a evolução das notas com dados de exemplo (só em desenvolvimento). */
  preview?: boolean;
  onOpenResultPreview?: () => void;
};

export function EssayListScreen(props: EssayListScreenProps) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <List userId={session.userId} {...props} />;
}

function List({ userId, onNewEssay, onOpenEssay, preview = false, onOpenResultPreview }: EssayListScreenProps & { userId: string }) {
  const [rows, setRows] = useState<OutboxRow[] | null>(null);

  // O acompanhamento vem do outbox deste aparelho: a consulta `GetEssayList` ainda é só
  // proposta e não foi aprovada (§1.7 do guia).
  useFocusEffect(
    useCallback(() => {
      let active = true;
      listOutbox(userId).then((all) => {
        if (active) setRows(all.filter((row) => row.route === 'submit-essay' && row.resourceId));
      });
      return () => {
        active = false;
      };
    }, [userId]),
  );

  return (
    <Screen
      header={
        <ScreenHeader
          title="Redação"
          icon={FileText}
          leading="none"
          right={<Button size="sm" variant="accent" icon={Plus} label="Nova" accessibilityLabel="Nova redação" onPress={onNewEssay} />}
        />
      }
    >
      {rows === null ? null : rows.length === 0 ? (
        <EmptyState icon={FileText} title="Nenhuma redação por aqui" message="Você ainda não enviou redações neste aparelho.">
          <Button label="Enviar primeira redação" variant="accent" onPress={onNewEssay} />
        </EmptyState>
      ) : (
        <View style={styles.list}>
          <AppText variant="subsection">Suas redações</AppText>
          {rows.map((row) => (
            <EssayListItem key={row.commandId} userId={userId} row={row} onOpen={onOpenEssay} />
          ))}
        </View>
      )}
      {preview && onOpenResultPreview ? <EssayEvolutionPreview onOpenResult={onOpenResultPreview} /> : null}
    </Screen>
  );
}

function EssayListItem({ userId, row, onOpen }: { userId: string; row: OutboxRow; onOpen: (essayId: string) => void }) {
  const essayId = row.resourceId ?? '';
  const state = useEssayScreenState(userId, essayId);
  const label = state.kind === 'failed' ? failureCopy(state.reason, null, null).message : stateMessage(state);
  const date = formatDayMonth(new Date(row.createdAt).toISOString());

  return (
    <Card onPress={() => onOpen(essayId)} accessibilityLabel={`Redação de ${date}. ${label}`}>
      <View style={styles.row}>
        <View style={styles.text}>
          <AppText variant="bodyStrong">Redação de {date}</AppText>
          <AppText variant="caption" tone="muted">
            {label}
          </AppText>
        </View>
        <ChevronRight size={16} color={Colors.inkMuted} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: Spacing.one },
});
