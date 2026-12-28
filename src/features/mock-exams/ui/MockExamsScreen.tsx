import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { ExamId } from '@contracts/queries/get-study-profile.query';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { FilterPills } from '@/components/FilterPills';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ChevronRight, Clock } from '@/components/icons';
import { Colors, Spacing, Vestibulares } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { useStudyProfile } from '@/core/study/profile';
import { useIsOnline } from '@/hooks/use-is-online';

import { formatDuration, paperTitle } from '../queries/attempt.mapper';
import { resultRows } from '../queries/history.mapper';
import {
  attemptKey,
  historyKey,
  localHistoryKey,
  useAttempt,
  useExamPapers,
  useLocalMockExams,
  useMockExamHistory,
} from '../queries/use-mock-exams.query';

const exams = (Object.keys(Vestibulares) as ExamId[]).map((id) => ({ id, label: Vestibulares[id].label }));

const header = <ScreenHeader title="Simulados" icon={Clock} leading="none" />;

export function MockExamsScreen() {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <MockExams userId={session.userId} />;
}

function MockExams({ userId }: { userId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const profile = useStudyProfile(userId);
  const [chosenExam, setExam] = useState<ExamId | null>(null);
  const exam = chosenExam ?? profile.data?.targetExam ?? 'enem';
  const papers = useExamPapers(exam);
  const attempt = useAttempt(userId).data;
  const history = useMockExamHistory(userId);
  const local = useLocalMockExams(userId);
  const online = useIsOnline();

  // A aba continua montada enquanto o aluno faz a prova: ao voltar, relê o que mudou.
  useFocusEffect(
    useCallback(() => {
      for (const queryKey of [attemptKey(userId), localHistoryKey(userId), historyKey(userId)]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    }, [queryClient, userId]),
  );

  // Sem conexão, só o que ainda está na fila: os resultados são do servidor.
  // Sem conexão, some a prova com imagem: ela só começa com internet.
  const visible = papers.data?.filter((paper) => online || !paper.requiresConnection);
  const hidden = papers.data && visible && visible.length < papers.data.length;

  const results = online
    ? resultRows(history.data?.pages.flatMap((page) => page.items) ?? [], local.data ?? [])
    : resultRows([], (local.data ?? []).filter((item) => item.state !== 'received'));

  return (
    <Screen header={header}>
      <FilterPills options={exams} value={exam} onChange={setExam} />
      <AppText variant="caption" tone="muted">
        Provas anteriores, com cronômetro. O resultado mostra quantas questões você acertou, sem nota estimada.
      </AppText>

      {attempt ? (
        <Card tone="accent" style={styles.card}>
          <Chip label="EM ANDAMENTO" tone="accent" />
          <AppText variant="subsection">{paperTitle(attempt.paper)}</AppText>
          <AppText variant="caption" tone="muted">
            {Object.keys(attempt.answers).length} de {attempt.questions.length} respondidas
          </AppText>
          <Button label="Continuar o simulado" variant="accent" onPress={() => router.push('/simulado/andamento')} />
        </Card>
      ) : null}

      <AppText variant="subsection">Provas</AppText>
      {papers.isError ? (
        <Banner tone="error" announce message="Não foi possível ler as provas guardadas no aparelho.">
          <Button label="Tentar de novo" variant="outline" onPress={() => void papers.refetch()} />
        </Banner>
      ) : visible ? (
        papers.data?.length === 0 ? (
          <AppText tone="muted">Ainda não há provas publicadas neste vestibular.</AppText>
        ) : (
          visible.map((paper) => (
            <Card key={paper.paperId} style={styles.card}>
              <AppText variant="subsection">{paperTitle(paper)}</AppText>
              <AppText variant="caption" tone="muted">
                {paper.questionCount} questões · {formatDuration(paper.durationMinutes * 60)}
              </AppText>
              <Button
                label="Fazer este simulado"
                accessibilityLabel={`Fazer o simulado ${paperTitle(paper)}`}
                variant="primary"
                onPress={() => router.push(`/simulado/${paper.paperId}`)}
              />
            </Card>
          ))
        )
      ) : (
        <ActivityIndicator accessibilityLabel="Carregando as provas" />
      )}

      {hidden ? (
        <OfflineNotice
          message={
            visible?.length === 0
              ? 'As provas deste vestibular têm imagens e só começam com internet.'
              : 'Algumas provas precisam de internet e estão escondidas.'
          }
        />
      ) : null}

      <AppText variant="subsection">Seus resultados</AppText>
      {!online ? <OfflineNotice message="Os resultados já corrigidos aparecem com internet." /> : null}
      {history.isError && online ? (
        <Banner tone="error" message="Não foi possível carregar seus resultados.">
          <Button label="Recarregar resultados" variant="outline" onPress={() => void history.refetch()} />
        </Banner>
      ) : null}
      {results.map((row) => (
        <Card
          key={row.mockExamId}
          onPress={() => router.push(`/simulado/resultado/${row.mockExamId}`)}
          accessibilityLabel={`${row.title}: ${row.detail}`}
        >
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{row.title}</AppText>
              <AppText variant="caption" tone="muted">
                {row.detail}
              </AppText>
            </View>
            <ChevronRight size={16} color={Colors.inkMuted} />
          </View>
        </Card>
      ))}
      {results.length === 0 && history.data && online ? (
        <AppText tone="muted">Os simulados que você concluir aparecem aqui.</AppText>
      ) : null}
      {history.hasNextPage && online ? (
        <Button
          label="Ver resultados anteriores"
          variant="outline"
          loading={history.isFetchingNextPage}
          onPress={() => void history.fetchNextPage()}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
