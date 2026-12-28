import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { EssayListItem as SentEssay } from '@contracts/queries/get-essay-list.query';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ChevronRight, FileText, Plus } from '@/components/icons';
import { Colors, Spacing } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { listOutbox } from '@/core/outbox/instance';
import type { OutboxRow } from '@/core/outbox/outbox';
import { formatDayMonth } from '@/hooks/format-day-month';
import { useIsOnline } from '@/hooks/use-is-online';

import { useEssayList } from '../queries/use-essay-list.query';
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

type Entry = { essayId: string; createdAt: number; local?: OutboxRow; sent?: SentEssay };

/** Junta o histórico do servidor com o que ainda só existe no aparelho (na fila ou sendo recebido). */
function mergeEntries(rows: readonly OutboxRow[], sent: readonly SentEssay[]): Entry[] {
  const known = new Set(sent.map((essay) => essay.essayId));
  const entries: Entry[] = sent.map((essay) => ({ essayId: essay.essayId, createdAt: Date.parse(essay.createdAt), sent: essay }));
  for (const row of rows) {
    if (row.resourceId && !known.has(row.resourceId)) entries.push({ essayId: row.resourceId, createdAt: row.createdAt, local: row });
  }
  return entries.sort((a, b) => b.createdAt - a.createdAt);
}

function List({ userId, onNewEssay, onOpenEssay, preview = false, onOpenResultPreview }: EssayListScreenProps & { userId: string }) {
  const [rows, setRows] = useState<OutboxRow[] | null>(null);
  const history = useEssayList(userId);
  const { refetch } = history;
  const online = useIsOnline();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      listOutbox(userId).then((all) => {
        if (active) setRows(all.filter((row) => row.route === 'submit-essay' && row.resourceId));
      });
      // Ao voltar para a lista, o andamento pode ter mudado no servidor.
      void refetch({ cancelRefetch: false });
      return () => {
        active = false;
      };
    }, [userId, refetch]),
  );

  // Sem conexão, só o que ainda está na fila do aparelho: o histórico e os resultados são do servidor.
  const entries = online
    ? mergeEntries(rows ?? [], history.data?.pages.flatMap((page) => page.items) ?? [])
    : mergeEntries((rows ?? []).filter((row) => row.state !== 'received'), []);
  const loading = rows === null || (history.isPending && history.fetchStatus === 'fetching');
  // Sem resposta do servidor a lista pode estar incompleta: a tela diz isso em vez de "nenhuma".
  const onlyLocal = online && !history.data && !loading;

  return (
    <Screen
      header={
        <ScreenHeader
          title="Redação"
          icon={FileText}
          leading="none"
          right={
            online ? (
              <Button size="sm" variant="accent" icon={Plus} label="Nova" accessibilityLabel="Nova redação" onPress={onNewEssay} />
            ) : undefined
          }
        />
      }
    >
      {!online ? (
        <OfflineNotice message="O histórico, os resultados e uma redação nova precisam de internet. O que está na fila aparece aqui e é enviado depois." />
      ) : null}
      {history.isError && online ? (
        <Banner tone="error" announce message="Não foi possível carregar o histórico. Verifique a conexão e tente de novo.">
          <Button label="Tentar de novo" variant="outline" onPress={() => void refetch()} />
        </Banner>
      ) : null}
      {onlyLocal ? (
        <AppText variant="caption" tone="muted">
          Mostrando só as redações deste aparelho.
        </AppText>
      ) : null}
      {entries.length > 0 ? (
        <View style={styles.list}>
          <AppText variant="subsection">Suas redações</AppText>
          {entries.map((entry) =>
            entry.local ? (
              <LocalEssayItem key={entry.essayId} userId={userId} row={entry.local} onOpen={onOpenEssay} />
            ) : entry.sent ? (
              <SentEssayItem key={entry.essayId} essay={entry.sent} onOpen={onOpenEssay} />
            ) : null,
          )}
          {history.hasNextPage && online ? (
            <Button
              label="Ver mais antigas"
              variant="outline"
              loading={history.isFetchingNextPage}
              onPress={() => void history.fetchNextPage()}
            />
          ) : null}
        </View>
      ) : loading ? (
        <ActivityIndicator accessibilityLabel="Carregando suas redações" />
      ) : history.data && online ? (
        <EmptyState icon={FileText} title="Nenhuma redação por aqui" message="Você ainda não enviou redações.">
          <Button label="Enviar primeira redação" variant="accent" onPress={onNewEssay} />
        </EmptyState>
      ) : null}
      {preview && onOpenResultPreview ? <EssayEvolutionPreview onOpenResult={onOpenResultPreview} /> : null}
    </Screen>
  );
}

function LocalEssayItem({ userId, row, onOpen }: { userId: string; row: OutboxRow; onOpen: (essayId: string) => void }) {
  const essayId = row.resourceId ?? '';
  const state = useEssayScreenState(userId, essayId);
  const label = state.kind === 'failed' ? failureCopy(state.reason, null, null).message : stateMessage(state);
  return <EssayCard essayId={essayId} createdAt={row.createdAt} label={label} onOpen={onOpen} />;
}

function SentEssayItem({ essay, onOpen }: { essay: SentEssay; onOpen: (essayId: string) => void }) {
  const label =
    essay.status === 'failed'
      ? failureCopy('CORRECTION_FAILED', null, null).message
      : stateMessage(
          essay.status === 'completed'
            ? { kind: 'completed', result: null, transcript: null, themeId: null }
            : { kind: 'processing', stalled: false },
        );
  return <EssayCard essayId={essay.essayId} createdAt={Date.parse(essay.createdAt)} label={label} onOpen={onOpen} />;
}

function EssayCard({ essayId, createdAt, label, onOpen }: { essayId: string; createdAt: number; label: string; onOpen: (essayId: string) => void }) {
  const date = formatDayMonth(new Date(createdAt).toISOString());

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
