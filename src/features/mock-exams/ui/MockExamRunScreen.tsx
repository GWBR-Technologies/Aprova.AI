import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import type { OptionId } from '@contracts/queries/get-exam-paper-questions.query';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { ContentBlocks } from '@/components/ContentBlocks';
import { ContentCredit } from '@/components/ContentCredit';
import { EmptyState } from '@/components/EmptyState';
import { ProgressBar } from '@/components/ProgressBar';
import { QuestionOptions } from '@/components/QuestionOptions';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Clock } from '@/components/icons';
import { StudyAreaLabels } from '@/constants/study-areas';
import { Colors, MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { clearExamAssets, useContentAssets } from '@/core/content/assets';
import { clearAttempt, saveProgress, type MockAttempt, type MockAttemptProgress } from '@/core/storage/mock-attempt';
import { formatClock } from '@/hooks/use-countdown';
import { useNow } from '@/hooks/use-now';
import { useLargeText } from '@/hooks/use-large-text';

import { completeMockExam } from '../commands/complete-mock-exam.command';
import { blankCount, imageIdsOf, paperTitle } from '../queries/attempt.mapper';
import { attemptKey, historyKey, useAttempt } from '../queries/use-mock-exams.query';

export function MockExamRunScreen() {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Run userId={session.userId} />;
}

function Run({ userId }: { userId: string }) {
  const router = useRouter();
  const attempt = useAttempt(userId);

  if (attempt.data) return <Exam userId={userId} attempt={attempt.data} />;

  return (
    <Screen header={<ScreenHeader title="Simulado" />}>
      {attempt.isPending ? (
        <ActivityIndicator accessibilityLabel="Abrindo o simulado" />
      ) : (
        <EmptyState icon={Clock} title="Nenhum simulado em andamento" message="Escolha uma prova para começar.">
          <Button
            label="Ver simulados"
            variant="outline"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/simulados'))}
          />
        </EmptyState>
      )}
    </Screen>
  );
}

// O andamento é do aparelho: a consulta é a única cópia na memória, e cada toque grava no arquivo.
function Exam({ userId, attempt }: { userId: string; attempt: MockAttempt }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const now = useNow();
  const [overview, setOverview] = useState(false);
  const large = useLargeText();
  const [finishing, setFinishing] = useState(false);
  const [notSaved, setNotSaved] = useState(false);
  const [notSent, setNotSent] = useState(false);

  const total = attempt.questions.length;
  const index = Math.min(attempt.index, total - 1);
  const question = attempt.questions[index];
  const images = useContentAssets(imageIdsOf([question]), 'exam');
  const elapsed = Math.max(0, Math.floor((now - Date.parse(attempt.startedAt)) / 1000));
  const remaining = attempt.paper.durationMinutes * 60 - elapsed;
  const answered = total - blankCount(attempt);

  // Dois toques podem chegar antes de a tela redesenhar: cada um parte do que já foi guardado.
  const latest = () => queryClient.getQueryData<MockAttempt>(attemptKey(userId)) ?? attempt;

  function update(progress: MockAttemptProgress) {
    queryClient.setQueryData<MockAttempt>(attemptKey(userId), { ...latest(), ...progress });
    try {
      saveProgress(userId, progress);
      setNotSaved(false);
    } catch {
      setNotSaved(true);
    }
  }

  function select(option: OptionId) {
    const answers = { ...latest().answers };
    // Tocar de novo na alternativa marcada deixa a questão em branco.
    if (answers[question.questionId] === option) delete answers[question.questionId];
    else answers[question.questionId] = option;
    update({ answers, index });
  }

  function goTo(next: number) {
    setOverview(false);
    update({ answers: latest().answers, index: next });
  }

  async function finish() {
    setFinishing(true);
    setNotSent(false);
    try {
      await completeMockExam(userId, latest(), new Date());
    } catch {
      // As respostas continuam no aparelho.
      setFinishing(false);
      setNotSent(true);
      return;
    }
    clearAttempt(userId);
    clearExamAssets();
    router.replace(`/simulado/resultado/${attempt.mockExamId}`);
    queryClient.setQueryData(attemptKey(userId), null);
    void queryClient.invalidateQueries({ queryKey: historyKey(userId) });
  }

  function confirmFinish() {
    const blank = blankCount(latest());
    Alert.alert(
      'Finalizar o simulado?',
      blank > 0
        ? `${blank} ${blank === 1 ? 'questão está em branco' : 'questões estão em branco'}. Depois de finalizar, não dá para voltar.`
        : 'Depois de finalizar, não dá para trocar as respostas.',
      [
        { text: 'Continuar a prova', style: 'cancel' },
        { text: 'Finalizar', onPress: () => void finish() },
      ],
    );
  }

  return (
    <Screen
      header={<ScreenHeader title={paperTitle(attempt.paper)} />}
      footer={
        <View style={styles.footer}>
          <View style={styles.flex}>
            <Button label="Anterior" variant="outline" disabled={index === 0} onPress={() => goTo(index - 1)} />
          </View>
          <View style={styles.flex}>
            {index === total - 1 ? (
              <Button label="Finalizar" variant="accent" loading={finishing} onPress={confirmFinish} />
            ) : (
              <Button label="Próxima" variant="primary" onPress={() => goTo(index + 1)} />
            )}
          </View>
        </View>
      }
    >
      <View style={styles.clock} accessible accessibilityRole="timer">
        <Clock size={16} color={Colors.inkMuted} strokeWidth={1.8} />
        <AppText variant="bodyStrong" style={styles.tabular}>
          {remaining > 0 ? `Tempo restante ${formatClock(remaining)}` : `Tempo esgotado há ${formatClock(-remaining)}`}
        </AppText>
      </View>
      {remaining <= 0 ? (
        <Banner tone="warning" message="O tempo da prova acabou. Você ainda pode terminar e finalizar." />
      ) : null}
      <ProgressBar value={answered / total} height={6} label="Questões respondidas" />
      <View style={[styles.summary, large && styles.stacked]}>
        <AppText variant="caption" tone="muted">
          Questão {question.number} · {index + 1} de {total} · {StudyAreaLabels[question.area]}
        </AppText>
        <Button
          label={overview ? 'Fechar lista' : 'Todas as questões'}
          variant="tonal"
          size="sm"
          onPress={() => setOverview(!overview)}
        />
      </View>
      {notSaved ? <Banner tone="error" announce message="Não foi possível guardar esta resposta no aparelho." /> : null}
      {notSent ? <Banner tone="error" announce message="Não foi possível finalizar agora. Tente de novo." /> : null}

      {overview ? (
        <>
          <AppText variant="caption" tone="muted">
            {answered} de {total} respondidas. Toque num número para ir até ele.
          </AppText>
          <View style={styles.grid}>
            {attempt.questions.map((item, position) => {
              const filled = attempt.answers[item.questionId] !== undefined;
              return (
                <Pressable
                  key={item.questionId}
                  accessibilityRole="button"
                  accessibilityLabel={`Questão ${item.number}, ${filled ? 'respondida' : 'em branco'}`}
                  accessibilityState={{ selected: position === index }}
                  onPress={() => goTo(position)}
                  style={[styles.cell, filled && styles.filled, position === index && styles.current]}
                >
                  <AppText variant="label" color={filled ? Colors.onPrimary : Colors.ink}>
                    {item.number}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <Button label="Finalizar o simulado" variant="outline" loading={finishing} onPress={confirmFinish} />
        </>
      ) : (
        <>
          <ContentBlocks blocks={question.statement} images={images} />
          <QuestionOptions
            options={question.options}
            selected={attempt.answers[question.questionId] ?? null}
            images={images}
            onSelect={select}
          />
          <ContentCredit exam={attempt.paper.exam} credit={question.credit} links={false} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  footer: { flexDirection: 'row', gap: 10 },
  clock: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tabular: { fontVariant: ['tabular-nums'] },
  summary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  cell: {
    minWidth: MinTouchTarget,
    minHeight: MinTouchTarget,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filled: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  current: { borderWidth: 2.5, borderColor: Colors.accent },
});
