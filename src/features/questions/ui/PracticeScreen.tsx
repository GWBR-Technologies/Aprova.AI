import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';

import type { OptionId } from '@contracts/queries/get-exam-paper-questions.query';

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
import { ReportProblemButton } from '@/components/ReportProblemButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Book } from '@/components/icons';
import { StudyAreaLabels } from '@/constants/study-areas';
import { Spacing, Vestibulares } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { useContentAssets } from '@/core/content/assets';
import type { LibraryQuestion } from '@/core/content/library';
import { progressKey } from '@/core/study/progress';
import { useIsOnline } from '@/hooks/use-is-online';
import { useReadAloud } from '@/hooks/use-read-aloud';

import { answerQuestion } from '../commands/answer-question.command';
import { usePracticeList, usePracticeQuestion, type PracticeFilter, type ReviewStart } from '../queries/use-practice.query';

export type PracticeScreenProps = PracticeFilter & {
  /** Revisa as vencidas em vez de treinar; o vestibular não filtra. */
  review?: ReviewStart;
  onClose: () => void;
};

export function PracticeScreen(props: PracticeScreenProps) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Practice userId={session.userId} {...props} />;
}

function Practice({ userId, onClose, review, ...filter }: PracticeScreenProps & { userId: string }) {
  const list = usePracticeList(userId, filter, review ?? null);
  const online = useIsOnline();
  // O já respondido é pulado, até o aluno pedir para ver tudo de novo.
  const [includeAnswered, setIncludeAnswered] = useState(false);
  // `undefined`: nenhuma escolhida ainda; `null`: a lista acabou. A questão aberta fica até o aluno
  // avançar, mesmo que a conexão caia.
  const [current, setCurrent] = useState<string | null | undefined>(undefined);
  const refs = list.data?.filter((ref) => includeAnswered || !ref.answered);
  const skipped = Boolean(refs && list.data && refs.length < list.data.length);
  const header = <ScreenHeader title={review ? 'Revisão' : 'Treino'} onBack={onClose} />;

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
        question={question.data}
        header={header}
        notice={notice}
        from={review ? 'review' : 'practice'}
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

  const seeAll = () => {
    setIncludeAnswered(true);
    setCurrent(undefined);
  };

  return (
    <Screen header={header}>
      {list.data?.length === 0 ? (
        review ? (
          <EmptyState icon={Book} title="Nada para revisar hoje" message="Os erros voltam aqui no dia de cada revisão." />
        ) : (
          <EmptyState icon={Book} title="Nenhuma questão publicada" message="Ainda não há questões para este filtro." />
        )
      ) : current === undefined ? (
        <EmptyState icon={Book} title="Sem questões sem conexão" message="As questões que faltam precisam de internet." />
      ) : refs.length === 0 ? (
        <EmptyState icon={Book} title="Você já respondeu todas" message="Não sobrou questão nova neste filtro." />
      ) : (
        <EmptyState icon={Book} title="Fim das questões" message="Você viu todas as questões disponíveis para este filtro." />
      )}
      {current === null ? notice : null}
      {skipped ? <Button label="Ver todas de novo" variant="tonal" onPress={seeAll} /> : null}
      <Button label="Voltar" variant="outline" onPress={onClose} />
    </Screen>
  );
}

function Question({
  userId,
  question,
  header,
  notice,
  from,
  onNext,
}: {
  userId: string;
  question: LibraryQuestion;
  header: ReactElement;
  notice: ReactElement | null;
  from: 'practice' | 'review';
  onNext: () => void;
}) {
  const [selected, setSelected] = useState<OptionId | null>(null);
  const [answered, setAnswered] = useState(false);
  const [notSaved, setNotSaved] = useState(false);
  const online = useIsOnline();
  const client = useQueryClient();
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
    })
      .catch(() => setNotSaved(true))
      .finally(() => void client.invalidateQueries({ queryKey: progressKey(userId) }));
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
        <Chip label={`${Vestibulares[question.exam].label} ${question.year}`} />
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
      <ReportProblemButton
        from={from}
        question={{ questionId: question.questionId, answerKeyVersion: question.answerKeyVersion, selectedOption: selected }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  listen: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  explanation: { gap: Spacing.two },
});
