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
import { OfflineNotice } from '@/components/OfflineNotice';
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
import { usePracticeList, usePracticeQuestion, type PracticeFilter } from '../queries/use-practice.query';

export type PracticeScreenProps = PracticeFilter & { onClose: () => void };

export function PracticeScreen(props: PracticeScreenProps) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Practice userId={session.userId} {...props} />;
}

function Practice({ userId, onClose, ...filter }: PracticeScreenProps & { userId: string }) {
  const list = usePracticeList(filter);
  const online = useIsOnline();
  // `undefined`: nenhuma escolhida ainda; `null`: a lista acabou. A questão aberta fica até o aluno
  // avançar, mesmo que a conexão caia.
  const [current, setCurrent] = useState<string | null | undefined>(undefined);
  const refs = list.data;
  const header = <ScreenHeader title="Treino" onBack={onClose} />;

  const availableFrom = (start: number) =>
    refs?.slice(start).find((ref) => online || !ref.requiresConnection)?.questionId ?? null;
  const next = () => setCurrent(availableFrom((refs?.findIndex((ref) => ref.questionId === current) ?? -1) + 1));

  if (current === undefined && refs) {
    const first = availableFrom(0);
    if (first !== null || refs.length === 0) setCurrent(first);
  }
  const question = usePracticeQuestion(current ?? null);
  // Retirada do acervo enquanto o aluno treinava: passa à seguinte.
  if (current && question.data === null) next();

  const notice =
    !online && refs?.some((ref) => ref.requiresConnection) ? (
      <OfflineNotice message="Algumas questões precisam de internet e estão escondidas." />
    ) : null;

  if (current && question.data) {
    return (
      <Question
        key={current}
        userId={userId}
        exam={filter.exam}
        question={question.data}
        header={header}
        notice={notice}
        onNext={next}
      />
    );
  }

  if (list.isError || question.isError) {
    return (
      <Screen header={header}>
        <Banner tone="error" announce message="Não foi possível ler as questões guardadas no aparelho.">
          <Button label="Tentar de novo" variant="outline" onPress={() => void (list.isError ? list.refetch() : question.refetch())} />
        </Banner>
      </Screen>
    );
  }

  if (!refs || current) {
    return (
      <Screen header={header}>
        <ActivityIndicator accessibilityLabel="Carregando as questões" />
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      {refs.length === 0 ? (
        <EmptyState icon={Book} title="Nenhuma questão publicada" message="Ainda não há questões para este filtro." />
      ) : current === undefined ? (
        <EmptyState icon={Book} title="Sem questões sem conexão" message="As questões deste filtro precisam de internet." />
      ) : (
        <EmptyState icon={Book} title="Fim das questões" message="Você viu todas as questões disponíveis para este filtro." />
      )}
      {current === null ? notice : null}
      <Button label="Voltar" variant="outline" onPress={onClose} />
    </Screen>
  );
}

function Question({
  userId,
  exam,
  question,
  header,
  notice,
  onNext,
}: {
  userId: string;
  exam: PracticeFilter['exam'];
  question: PracticeQuestion;
  header: ReactElement;
  notice: ReactElement | null;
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
      {notice}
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
