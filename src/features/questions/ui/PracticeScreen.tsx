import { useState, type ReactElement } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';

import type { OptionId } from '@contracts/queries/get-exam-paper-questions.query';
import type { PracticeQuestion } from '@contracts/queries/get-practice-questions.query';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { blocksText, ContentBlocks } from '@/components/ContentBlocks';
import { EmptyState } from '@/components/EmptyState';
import { ListenButton } from '@/components/ListenButton';
import { QuestionOptions } from '@/components/QuestionOptions';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Book } from '@/components/icons';
import { StudyAreaLabels } from '@/constants/study-areas';
import { Spacing, Vestibulares } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { useContentAssets } from '@/core/content/assets';
import { useIsOnline } from '@/hooks/use-is-online';
import { useReadAloud } from '@/hooks/use-read-aloud';

import { answerQuestion } from '../commands/answer-question.command';
import { usePracticeQuestions, type PracticeFilter } from '../queries/use-practice.query';

export type PracticeScreenProps = PracticeFilter & { onClose: () => void };

export function PracticeScreen(props: PracticeScreenProps) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Practice userId={session.userId} {...props} />;
}

// Quantas questões antes do fim da página a seguinte já é pedida.
const PREFETCH = 3;

function Practice({ userId, onClose, ...filter }: PracticeScreenProps & { userId: string }) {
  const practice = usePracticeQuestions(filter);
  const [index, setIndex] = useState(0);
  const questions = practice.data?.pages.flatMap((page) => page.items) ?? [];
  const question = questions[index];
  const header = <ScreenHeader title="Treino" onBack={onClose} />;

  function next() {
    setIndex(index + 1);
    if (index + 1 >= questions.length - PREFETCH && practice.hasNextPage && !practice.isFetchingNextPage) {
      void practice.fetchNextPage();
    }
  }

  if (question) {
    return (
      <Question key={question.questionId} userId={userId} exam={filter.exam} question={question} header={header} onNext={next} />
    );
  }

  if (practice.isError) {
    return (
      <Screen header={header}>
        <Banner tone="error" announce message="Não foi possível carregar as questões. Verifique a conexão e tente de novo.">
          <Button
            label="Tentar de novo"
            variant="outline"
            onPress={() => void (practice.data ? practice.fetchNextPage() : practice.refetch())}
          />
        </Banner>
      </Screen>
    );
  }

  if (practice.isPaused) {
    return (
      <Screen header={header}>
        <Banner tone="warning" message="Sem conexão. As questões carregam quando a internet voltar." />
      </Screen>
    );
  }

  if (!practice.data || practice.isFetchingNextPage) {
    return (
      <Screen header={header}>
        <ActivityIndicator accessibilityLabel="Carregando as questões" />
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      {index === 0 ? (
        <EmptyState icon={Book} title="Nenhuma questão publicada" message="Ainda não há questões para este filtro." />
      ) : (
        <EmptyState icon={Book} title="Fim das questões" message="Você viu todas as questões publicadas para este filtro." />
      )}
      <Button label="Voltar" variant="outline" onPress={onClose} />
    </Screen>
  );
}

function Question({
  userId,
  exam,
  question,
  header,
  onNext,
}: {
  userId: string;
  exam: PracticeFilter['exam'];
  question: PracticeQuestion;
  header: ReactElement;
  onNext: () => void;
}) {
  const [selected, setSelected] = useState<OptionId | null>(null);
  const [answered, setAnswered] = useState(false);
  const [notSaved, setNotSaved] = useState(false);
  const online = useIsOnline();
  const blocks = [...question.statement, ...question.options.flatMap((option) => option.content), ...(question.explanation ?? [])];
  const images = useContentAssets(
    blocks.flatMap((block) => (block.kind === 'image' ? [block.assetId] : [])),
    'cache',
  );
  const statement = useReadAloud(
    [blocksText(question.statement), ...question.options.map((o) => `Alternativa ${o.id}: ${blocksText(o.content)}`)].join('\n'),
  );
  const explanation = useReadAloud(blocksText(question.explanation ?? []));
  const correct = selected === question.correctOption;

  function confirm() {
    if (!selected) return;
    setAnswered(true);
    answerQuestion(userId, {
      questionId: question.questionId,
      selectedOption: selected,
      answerKeyVersion: question.answerKeyVersion,
    }).catch(() => setNotSaved(true));
  }

  return (
    <Screen
      header={header}
      footer={
        answered ? (
          <Button label="Próxima questão" variant="primary" onPress={onNext} />
        ) : (
          <Button label="Confirmar resposta" variant="accent" disabled={!selected} onPress={confirm} />
        )
      }
    >
      <View style={styles.meta}>
        <Chip label={`${Vestibulares[exam].label} ${question.year}`} />
        <Chip label={StudyAreaLabels[question.area]} tone="neutral" />
        {question.foreignLanguage ? <Chip label={question.foreignLanguage === 'en' ? 'Inglês' : 'Espanhol'} tone="neutral" /> : null}
      </View>
      <View style={styles.listen}>
        <AppText variant="caption" tone="muted">
          {[question.stage, `Questão ${question.number}`, question.subject].filter(Boolean).join(' · ')}
        </AppText>
        <ListenButton speaking={statement.speaking} onPress={statement.toggle} label="a pergunta" />
      </View>

      <ContentBlocks blocks={question.statement} images={images} />
      <QuestionOptions
        options={question.options}
        selected={selected}
        correct={answered ? question.correctOption : null}
        images={images}
        onSelect={setSelected}
      />

      {answered ? (
        <Banner
          tone={correct ? 'success' : 'error'}
          announce
          message={correct ? 'Resposta correta.' : `Resposta incorreta. A certa é a ${question.correctOption}.`}
        />
      ) : null}
      {notSaved ? <Banner tone="warning" announce message="Não foi possível guardar esta resposta no seu histórico." /> : null}
      {answered && question.explanation ? (
        <Card style={styles.explanation}>
          <View style={styles.listen}>
            <AppText variant="label">Por que a alternativa {question.correctOption} está certa</AppText>
            <ListenButton speaking={explanation.speaking} onPress={explanation.toggle} label="a explicação" />
          </View>
          <ContentBlocks blocks={question.explanation} images={images} />
        </Card>
      ) : null}

      <AppText variant="caption" tone="muted">
        {question.credit}
      </AppText>
      {online ? (
        <Button label="Abrir a prova oficial" variant="outline" onPress={() => void Linking.openURL(question.sourceUrl)} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  listen: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  explanation: { gap: Spacing.two },
});
