import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { ExamId } from '@contracts/queries/get-study-profile.query';
import type {
  AccuracyTotals,
  EssayScore,
  PerformanceSummaryView,
  SubjectAccuracy,
} from '@contracts/queries/get-performance-summary.query';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Notice } from '@/components/Notice';
import { OfflineNotice } from '@/components/OfflineNotice';
import { ProgressBar } from '@/components/ProgressBar';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ChartLine } from '@/components/icons';
import { StudyAreaLabels } from '@/constants/study-areas';
import { Colors, Spacing, Vestibulares } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { formatDayMonth } from '@/hooks/format-day-month';
import { formatDuration } from '@/hooks/format-duration';
import { useIsOnline } from '@/hooks/use-is-online';
import { useLargeText } from '@/hooks/use-large-text';

import { usePerformance } from '../queries/use-performance.query';

export type PerformanceScreenProps = { onClose: () => void; onReview: () => void };

export function PerformanceScreen(props: PerformanceScreenProps) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Performance userId={session.userId} {...props} />;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

const hits = ({ answered, correct }: AccuracyTotals) =>
  answered === 0 ? 'Sem respostas' : `${correct} de ${plural(answered, 'questão', 'questões')}`;

const weekday = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
// O dia já vem no fuso de São Paulo: ao meio-dia UTC ele não muda em fuso nenhum do Brasil.
const dayLabel = (date: string) => `${weekday[new Date(`${date}T12:00:00Z`).getUTCDay()]} ${date.slice(8)}/${date.slice(5, 7)}`;

const examName = (exam: ExamId | string) => (Object.hasOwn(Vestibulares, exam) ? Vestibulares[exam as ExamId].label : exam);

/** Há quanto tempo foi a última atualização do servidor; vazio se a data não der para ler. */
function updatedAgo(asOf: string, now: number): string | null {
  const minutes = Math.floor(Math.max(0, now - Date.parse(asOf)) / 60_000);
  if (Number.isNaN(minutes)) return null;
  if (minutes < 1) return 'Atualizado agora há pouco';
  if (minutes < 60) return `Atualizado há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `Atualizado há ${hours}h` : `Atualizado há ${plural(Math.floor(hours / 24), 'dia', 'dias')}`;
}

const isEmpty = (view: PerformanceSummaryView) =>
  view.questions.total.answered === 0 &&
  view.mockExams.completed === 0 &&
  view.essays.corrected === 0 &&
  view.focus.last30DaysSeconds === 0;

function Performance({ userId, onClose, onReview }: PerformanceScreenProps & { userId: string }) {
  const summary = usePerformance(userId);
  const online = useIsOnline();
  const view = summary.data;
  const header = <ScreenHeader title="Desempenho" icon={ChartLine} onBack={onClose} />;

  if (!online) {
    return (
      <Screen header={header}>
        <OfflineNotice message="O desempenho precisa de internet. A revisão de erros funciona sem ela." />
        <Button label="Revisar erros" variant="outline" onPress={onReview} />
      </Screen>
    );
  }

  if (!view) {
    return (
      <Screen header={header}>
        {summary.isError ? (
          <Banner tone="error" announce message="Não foi possível carregar o seu desempenho.">
            <Button label="Tentar de novo" variant="outline" onPress={() => void summary.refetch()} />
          </Banner>
        ) : (
          <ActivityIndicator accessibilityLabel="Carregando o desempenho" />
        )}
      </Screen>
    );
  }

  if (isEmpty(view)) {
    return (
      <Screen header={header}>
        <EmptyState
          icon={ChartLine}
          title="Você ainda não tem dados de desempenho"
          message="Responda questões, faça um simulado ou estude com o cronômetro para ver o seu desempenho."
        />
      </Screen>
    );
  }

  const updated = updatedAgo(view.asOf, summary.dataUpdatedAt);

  return (
    <Screen header={header}>
      {updated ? (
        <AppText variant="tiny" tone="muted">
          {updated}
        </AppText>
      ) : null}
      {view.reviewDueCount > 0 ? (
        <Button
          label={`Revisar ${plural(view.reviewDueCount, 'erro', 'erros')} de hoje`}
          variant="accent"
          onPress={onReview}
        />
      ) : null}
      <Questions questions={view.questions} />
      <MockExams mockExams={view.mockExams} />
      <Essays essays={view.essays} />
      <Focus focus={view.focus} />
    </Screen>
  );
}

function Title({ children }: { children: string }) {
  return (
    <AppText variant="subsection" accessibilityRole="header">
      {children}
    </AppText>
  );
}

function Accuracy({ name, totals }: { name: string; totals: AccuracyTotals }) {
  const large = useLargeText();
  return (
    <View style={styles.entry} accessible accessibilityLabel={`${name}: ${totals.answered === 0 ? 'sem respostas' : `${hits(totals)} certas`}`}>
      <View style={[styles.line, large && styles.stacked]}>
        <AppText variant="label">{name}</AppText>
        <AppText variant="caption" tone="muted">
          {hits(totals)}
        </AppText>
      </View>
      <ProgressBar value={totals.answered === 0 ? 0 : totals.correct / totals.answered} />
    </View>
  );
}

function Highlight({ label, subject }: { label: string; subject: SubjectAccuracy }) {
  return (
    <View accessible style={styles.grow}>
      <AppText variant="tiny" tone="muted">
        {label}
      </AppText>
      <AppText variant="bodyStrong">{subject.subject}</AppText>
      <AppText variant="tiny" tone="muted">
        {hits(subject)}
      </AppText>
    </View>
  );
}

function Questions({ questions }: { questions: PerformanceSummaryView['questions'] }) {
  const { total, byArea, bySubject, strongestSubject, weakestSubject } = questions;
  const large = useLargeText();
  return (
    <>
      <Title>Questões</Title>
      {total.answered === 0 ? (
        <AppText tone="muted">Você ainda não respondeu questões.</AppText>
      ) : (
        <Card style={styles.card}>
          <AppText variant="bodyStrong">
            {plural(total.correct, 'certa', 'certas')} em {plural(total.answered, 'questão', 'questões')}
          </AppText>
          <AppText variant="tiny" tone="muted">
            Cada questão conta uma vez, pela última resposta.
          </AppText>
          {byArea.map((area) => (
            <Accuracy key={area.area} name={StudyAreaLabels[area.area]} totals={area} />
          ))}
        </Card>
      )}
      {strongestSubject && weakestSubject ? (
        <Card style={[styles.pair, large && styles.stacked]}>
          <Highlight label="Matéria mais forte" subject={strongestSubject} />
          <Highlight label="Matéria mais fraca" subject={weakestSubject} />
        </Card>
      ) : null}
      {bySubject.length > 0 ? (
        <Card style={styles.card}>
          {bySubject.map((subject) => (
            <Accuracy key={`${subject.area}-${subject.subject}`} name={subject.subject} totals={subject} />
          ))}
        </Card>
      ) : null}
    </>
  );
}

function MockExams({ mockExams }: { mockExams: PerformanceSummaryView['mockExams'] }) {
  return (
    <>
      <Title>Simulados</Title>
      {mockExams.recent.length === 0 ? (
        <AppText tone="muted">Nenhum simulado concluído.</AppText>
      ) : (
        <Card style={styles.card}>
          {mockExams.recent.map((mock) => (
            <View key={mock.mockExamId} accessible>
              <AppText variant="label">{`${examName(mock.exam)} ${mock.year} · ${mock.stage}`}</AppText>
              <AppText variant="caption" tone="muted">
                {mock.correct} de {mock.total} acertos · {formatDayMonth(mock.createdAt)}
              </AppText>
            </View>
          ))}
        </Card>
      )}
    </>
  );
}

const maxTotal = (score: EssayScore) => score.criteria.reduce((sum, criterion) => sum + criterion.maxScore, 0);

function Essays({ essays }: { essays: PerformanceSummaryView['essays'] }) {
  const large = useLargeText();
  return (
    <>
      <Title>Redações</Title>
      {essays.byRubric.length === 0 ? (
        <AppText tone="muted">Nenhuma redação corrigida.</AppText>
      ) : (
        <>
          {essays.byRubric.map(({ rubricId, recent }) => (
            <Card key={rubricId} style={styles.card}>
              <AppText variant="bodyStrong">{examName(rubricId)}</AppText>
              {recent.map((score) => (
                <View key={score.essayId} style={styles.line} accessible>
                  <AppText variant="caption" tone="muted">
                    {formatDayMonth(score.createdAt)}
                  </AppText>
                  <AppText variant="label">{`${score.total} de ${maxTotal(score)}`}</AppText>
                </View>
              ))}
              {recent[0] ? (
                <>
                  <AppText variant="tiny" tone="muted">
                    Por competência, na mais recente
                  </AppText>
                  {recent[0].criteria.map((criterion) => (
                    <View key={criterion.id} style={[styles.line, large && styles.stacked]} accessible>
                      <AppText variant="caption" style={large ? undefined : styles.flex}>
                        {criterion.name}
                      </AppText>
                      <AppText variant="caption" tone="muted">{`${criterion.score} de ${criterion.maxScore}`}</AppText>
                    </View>
                  ))}
                </>
              ) : null}
            </Card>
          ))}
          <Notice text="Notas estimadas por correção de IA. Não substituem a nota oficial da prova." />
        </>
      )}
    </>
  );
}

function Focus({ focus }: { focus: PerformanceSummaryView['focus'] }) {
  const longest = Math.max(1, ...focus.days.map((day) => day.focusSeconds));
  return (
    <>
      <Title>Tempo de foco</Title>
      <Card style={styles.card}>
        {focus.days.map((day) => (
          <View
            key={day.date}
            style={styles.entry}
            accessible
            accessibilityLabel={`${dayLabel(day.date)}: ${formatDuration(day.focusSeconds)}, ${plural(day.sessions, 'sessão', 'sessões')}`}>
            <View style={styles.line}>
              <AppText variant="caption">{dayLabel(day.date)}</AppText>
              <AppText variant="caption" tone="muted">
                {formatDuration(day.focusSeconds)}
              </AppText>
            </View>
            <ProgressBar value={day.focusSeconds / longest} color={Colors.success} />
          </View>
        ))}
        <AppText variant="label">{formatDuration(focus.last30DaysSeconds)} nos últimos 30 dias</AppText>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flexGrow: 1, flexShrink: 1 },
  card: { gap: Spacing.three },
  entry: { gap: Spacing.one },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
  stacked: { flexDirection: 'column', gap: Spacing.half },
  pair: { flexDirection: 'row', gap: Spacing.three },
});
