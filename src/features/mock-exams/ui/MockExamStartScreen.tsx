import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { ActivityIndicator, Alert, StyleSheet } from 'react-native';

import type { ForeignLanguage } from '@contracts/queries/get-exam-paper-questions.query';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ContentCredit } from '@/components/ContentCredit';
import { FilterPills } from '@/components/FilterPills';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Spacing } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import type { LibraryPaper } from '@/core/content/library';
import { useIsOnline } from '@/hooks/use-is-online';

import { discardMockExam, startMockExam } from '../commands/start-mock-exam.command';
import { formatDuration, LanguageLabels, languagesOf, paperTitle, withoutAnswerKey } from '../queries/attempt.mapper';
import { attemptKey, useAttempt, useExamPaper } from '../queries/use-mock-exams.query';

export function MockExamStartScreen({ paperId }: { paperId: string }) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Start userId={session.userId} paperId={paperId} />;
}

function Start({ userId, paperId }: { userId: string; paperId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const paper = useExamPaper(paperId);
  const attempt = useAttempt(userId);
  const header = <ScreenHeader title={paper.data ? paperTitle(paper.data.paper) : 'Simulado'} />;

  function discard() {
    Alert.alert('Descartar o simulado em andamento?', 'As respostas dele serão apagadas.', [
      { text: 'Manter', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: () => {
          discardMockExam(userId);
          void queryClient.invalidateQueries({ queryKey: attemptKey(userId) });
        },
      },
    ]);
  }

  if (attempt.data) {
    return (
      <Screen header={header}>
        <Card style={styles.card}>
          <AppText variant="subsection">Você já tem um simulado em andamento</AppText>
          <AppText tone="muted">{paperTitle(attempt.data.paper)}</AppText>
          <Button label="Continuar o simulado" variant="accent" onPress={() => router.replace('/simulado/andamento')} />
          <Button label="Descartar e escolher outro" variant="outline" onPress={discard} />
        </Card>
      </Screen>
    );
  }

  if (paper.data) return <Ready userId={userId} view={paper.data} header={header} />;

  return (
    <Screen header={header}>
      {paper.isError ? (
        <Banner tone="error" announce message="Não foi possível ler a prova guardada no aparelho.">
          <Button label="Tentar de novo" variant="outline" onPress={() => void paper.refetch()} />
        </Banner>
      ) : paper.data === null ? (
        <Banner tone="info" message="Esta prova não está mais disponível." />
      ) : (
        <ActivityIndicator accessibilityLabel="Carregando a prova" />
      )}
    </Screen>
  );
}

function Ready({ userId, view, header }: { userId: string; view: LibraryPaper; header: ReactElement }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [language, setLanguage] = useState<ForeignLanguage | null>(null);
  const [download, setDownload] = useState<{ done: number; total: number } | null>(null);
  const [starting, setStarting] = useState(false);
  const [failed, setFailed] = useState(false);
  const online = useIsOnline();
  const needsConnection = !online && view.paper.requiresConnection;
  const languages = languagesOf(view.questions);
  const chosen = language ?? (languages.length === 1 ? languages[0] : null);
  // Uma prova tem um só crédito e um só caderno.
  const first = view.questions[0];

  async function start() {
    setStarting(true);
    setFailed(false);
    try {
      await startMockExam({
        userId,
        paper: view.paper,
        questions: view.questions.map(withoutAnswerKey),
        foreignLanguage: chosen,
        onProgress: (done, total) => setDownload({ done, total }),
      });
    } catch {
      setFailed(true);
      setStarting(false);
      setDownload(null);
      return;
    }
    router.replace('/simulado/andamento');
    void queryClient.invalidateQueries({ queryKey: attemptKey(userId) });
  }

  return (
    <Screen
      header={header}
      footer={
        <Button
          label="Começar o simulado"
          variant="accent"
          loading={starting}
          disabled={needsConnection || (languages.length > 0 && !chosen)}
          disabledReason={needsConnection ? 'Esta prova tem imagens e só começa com internet.' : 'Escolha a língua estrangeira.'}
          onPress={() => void start()}
        />
      }
    >
      <Card style={styles.card}>
        <AppText variant="subsection">
          {view.paper.questionCount} questões · {formatDuration(view.paper.durationMinutes * 60)}
        </AppText>
        <AppText variant="caption" tone="muted">
          O cronômetro começa depois que as imagens forem baixadas. A partir daí você pode responder sem conexão.
        </AppText>
        <AppText variant="caption" tone="muted">
          Se o tempo acabar, você ainda pode terminar. O resultado informa quanto tempo levou.
        </AppText>
      </Card>

      {languages.length > 1 ? (
        <>
          <AppText variant="subsection">Língua estrangeira</AppText>
          <FilterPills
            options={languages.map((id) => ({ id, label: LanguageLabels[id] }))}
            value={chosen}
            onChange={setLanguage}
          />
        </>
      ) : null}

      {starting && download && download.total > 0 ? (
        <AppText accessibilityLiveRegion="polite">
          Baixando imagens: {download.done} de {download.total}
        </AppText>
      ) : null}
      {failed ? (
        <Banner
          tone="error"
          announce
          message="Não foi possível baixar a prova inteira. Verifique a conexão e tente de novo. O cronômetro não começou."
        />
      ) : null}

      {first ? <ContentCredit exam={view.paper.exam} credit={first.credit} sourceUrl={first.sourceUrl} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ card: { gap: Spacing.two } });
