import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { MockExamResult } from '@contracts/queries/get-mock-exam-result.query';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ContentCredit } from '@/components/ContentCredit';
import { IconButton } from '@/components/IconButton';
import { OfflineNotice } from '@/components/OfflineNotice';
import { ProgressBar } from '@/components/ProgressBar';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Flag } from '@/components/icons';
import { feedbackHref } from '@/constants/feedback';
import { StudyAreaLabels } from '@/constants/study-areas';
import { Colors, Spacing } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { useOutboxOfResource } from '@/core/outbox/use-resource-row';
import { useIsOnline } from '@/hooks/use-is-online';

import { formatDuration, LanguageLabels, paperTitle } from '../queries/attempt.mapper';
import { useExamPaper, useMockExamResult } from '../queries/use-mock-exams.query';

export function MockExamResultScreen({ mockExamId }: { mockExamId: string }) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Result userId={session.userId} mockExamId={mockExamId} />;
}

function Result({ userId, mockExamId }: { userId: string; mockExamId: string }) {
  const router = useRouter();
  const query = useMockExamResult(userId, mockExamId);
  const outbox = useOutboxOfResource(userId, mockExamId);
  const view = query.data;
  const { refetch } = query;
  const online = useIsOnline();

  // O envio saiu do aparelho: já vale perguntar pelo resultado.
  useEffect(() => {
    if (outbox?.state === 'received') void refetch();
  }, [outbox?.state, refetch]);

  const back = (
    <Button
      label="Voltar aos simulados"
      variant="outline"
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/simulados'))}
    />
  );
  const header = <ScreenHeader title={view?.result && online ? paperTitle(view.result.paper) : 'Resultado do simulado'} />;
  // O resultado é do servidor: sem conexão, a tela só fala do envio que ainda está no aparelho.
  if (!online && (!outbox || outbox.state === 'received')) {
    return (
      <Screen header={header} footer={back}>
        <OfflineNotice message="O resultado deste simulado aparece com internet." />
      </Screen>
    );
  }

  if (view?.status === 'completed' && view.result) {
    return (
      <Screen header={header} footer={back}>
        <Completed result={view.result} />
      </Screen>
    );
  }

  const waiting = outbox?.state === 'queued-locally' || outbox?.state === 'sending';

  return (
    <Screen header={header} footer={back}>
      {outbox?.state === 'failed' ? (
        <Banner tone="error" announce message="O envio deste simulado foi recusado, e ele não será corrigido." />
      ) : view?.status === 'failed' ? (
        <Banner tone="error" announce message="Não foi possível corrigir este simulado." />
      ) : waiting ? (
        <Banner tone="info" message="Simulado guardado no aparelho. Ele é enviado e corrigido quando houver conexão." />
      ) : view !== undefined ? (
        <>
          <Banner tone="info" message="Corrigindo suas respostas. Você pode sair desta tela e voltar depois." />
          <ActivityIndicator accessibilityLabel="Corrigindo" />
          <Button label="Atualizar" variant="tonal" loading={query.isFetching} onPress={() => void refetch()} />
        </>
      ) : query.isError ? (
        <Banner tone="error" announce message="Não foi possível abrir este resultado. Verifique a conexão e tente de novo.">
          <Button label="Tentar de novo" variant="outline" onPress={() => void refetch()} />
        </Banner>
      ) : query.isPaused ? (
        <Banner tone="warning" message="Sem conexão. O resultado aparece quando a internet voltar." />
      ) : (
        <ActivityIndicator accessibilityLabel="Carregando o resultado" />
      )}
    </Screen>
  );
}

function Completed({ result }: { result: MockExamResult }) {
  const router = useRouter();
  // O resultado não traz o crédito: ele está na prova guardada no aparelho.
  const source = useExamPaper(result.paper.paperId).data?.questions[0];
  const report = (item: MockExamResult['wrong'][number]) =>
    router.push(
      feedbackHref('mock_result', {
        questionId: item.questionId,
        answerKeyVersion: item.answerKeyVersion,
        selectedOption: item.selectedOption,
      }),
    );
  return (
    <>
      {result.recalculated ? (
        <Banner tone="info" message="O gabarito oficial mudou, e este resultado foi recalculado." />
      ) : null}
      <Card tone="primary" padding={20}>
        <AppText variant="display" color={Colors.onPrimary} align="center">
          {result.correct} de {result.total}
        </AppText>
        <AppText variant="caption" color={Colors.onPrimaryMuted} align="center">
          questões certas · {formatDuration(result.durationSeconds)} de {formatDuration(result.paper.durationMinutes * 60)}
        </AppText>
        {result.foreignLanguage ? (
          <AppText variant="caption" color={Colors.onPrimaryMuted} align="center">
            Língua estrangeira: {LanguageLabels[result.foreignLanguage]}
          </AppText>
        ) : null}
      </Card>
      <AppText variant="caption" tone="muted">
        O resultado mostra acertos. Não é a nota oficial nem uma estimativa dela.
      </AppText>

      <AppText variant="subsection">Por área</AppText>
      {result.byArea.map((area) => (
        <View key={area.area} style={styles.area}>
          <View style={styles.row}>
            <AppText variant="bodyStrong">{StudyAreaLabels[area.area]}</AppText>
            <AppText variant="caption" tone="muted">
              {area.correct} de {area.total}
            </AppText>
          </View>
          <ProgressBar
            value={area.total ? area.correct / area.total : 0}
            color={Colors.success}
            height={6}
            label={`${StudyAreaLabels[area.area]}: ${area.correct} de ${area.total}`}
          />
        </View>
      ))}

      {result.annulled.length > 0 ? (
        <>
          <AppText variant="subsection">Questões anuladas</AppText>
          <AppText tone="muted">
            {result.annulled.map((item) => item.number).join(', ')}.{' '}
            {result.paper.exam === 'fuvest' ? 'Contam como acerto.' : 'Ficaram fora do total.'}
          </AppText>
        </>
      ) : null}

      {result.wrong.length > 0 ? (
        <>
          <AppText variant="subsection">Erradas e em branco</AppText>
          <AppText variant="caption" tone="muted">
            Achou um erro numa questão? Toque na bandeira ao lado dela.
          </AppText>
          <Card style={styles.list}>
            {result.wrong.map((item) => (
              <View key={item.questionId} style={styles.row}>
                <View style={styles.flex}>
                  <AppText variant="bodyStrong">Questão {item.number}</AppText>
                  <AppText variant="caption" tone="muted">
                    {item.selectedOption ? `você marcou ${item.selectedOption}` : 'em branco'} · certa: {item.correctOption}
                  </AppText>
                </View>
                <IconButton
                  icon={Flag}
                  variant="plain"
                  accessibilityLabel={`Relatar um problema na questão ${item.number}`}
                  onPress={() => report(item)}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {source ? <ContentCredit exam={result.paper.exam} credit={source.credit} sourceUrl={source.sourceUrl} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  area: { gap: Spacing.one },
  list: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
});
