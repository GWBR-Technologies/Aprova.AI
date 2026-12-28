import type { AccuracyRow, PerformanceReadStore } from '../ports/performance.port.ts';
import { latestAsOf } from './latest-as-of.ts';

import type { AccuracyTotals, PerformanceSummaryView, SubjectAccuracy } from '@contracts/queries/get-performance-summary.query.ts';
import type { StudyArea } from '@contracts/queries/get-study-profile.query.ts';

/** Questões respondidas para uma matéria ser comparada com as outras. */
const MIN_SUBJECT_SAMPLE = 10;
const RECENT_SCORES = 10;
const FOCUS_DAYS = 7;
const FOCUS_TOTAL_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const AREAS: StudyArea[] = ['linguagens', 'matematica', 'natureza', 'humanas'];

/** `dayOf` vem da composição, porque consultas não importam o domínio. */
type Deps = { reads: PerformanceReadStore; now: () => Date; dayOf: (at: Date) => string };

const totals = (rows: AccuracyTotals[]): AccuracyTotals => ({
  answered: rows.reduce((n, r) => n + r.answered, 0),
  correct: rows.reduce((n, r) => n + r.correct, 0),
});

/** Só compara a partir de duas matérias com amostra; com todas iguais, nenhuma é mais forte ou mais fraca. */
function compareSubjects(bySubject: SubjectAccuracy[]) {
  const rate = (s: SubjectAccuracy) => s.correct / s.answered;
  const eligible = bySubject.filter((s) => s.answered >= MIN_SUBJECT_SAMPLE);
  const [first, ...others] = eligible;
  if (!first || others.every((s) => rate(s) === rate(first))) return { strongestSubject: null, weakestSubject: null };
  // Vêm da mais respondida para a menos: no empate, fica a primeira.
  return {
    strongestSubject: others.reduce((best, s) => (rate(s) > rate(best) ? s : best), first),
    weakestSubject: others.reduce((worst, s) => (rate(s) < rate(worst) ? s : worst), first),
  };
}

function questionStats(rows: AccuracyRow[]): PerformanceSummaryView['questions'] {
  const bySubject = rows
    .flatMap(({ area, subject, answered, correct }) => (subject === null ? [] : [{ area, subject, answered, correct }]))
    .sort((a, b) => b.answered - a.answered || a.subject.localeCompare(b.subject, 'pt-BR'));
  return {
    total: totals(rows),
    byArea: AREAS.map((area) => ({ area, ...totals(rows.filter((r) => r.area === area)) })),
    bySubject,
    ...compareSubjects(bySubject),
  };
}

/** Montado na leitura, a partir das projeções; sem dado nenhum, devolve tudo zerado. */
export function makeGetPerformanceSummaryHandler({ reads, now, dayOf }: Deps) {
  return async (userId: string): Promise<PerformanceSummaryView> => {
    const at = now();
    const lastDays = Array.from({ length: FOCUS_TOTAL_DAYS }, (_, n) => dayOf(new Date(at.getTime() - (FOCUS_TOTAL_DAYS - 1 - n) * DAY_MS)));
    const [accuracy, mockExams, essays, focus] = await Promise.all([
      reads.accuracy(userId, dayOf(at)),
      reads.mockExams(userId, RECENT_SCORES),
      reads.essays(userId, RECENT_SCORES),
      reads.focusSince(userId, lastDays[0] ?? dayOf(at)),
    ]);
    const focusByDay = new Map(focus.map((f) => [f.date, f]));

    return {
      questions: questionStats(accuracy),
      mockExams: {
        completed: mockExams[0]?.count ?? 0,
        recent: mockExams.map(({ id, result, createdAt }) => ({
          mockExamId: id,
          exam: result.paper.exam,
          year: result.paper.year,
          stage: result.paper.stage,
          foreignLanguage: result.foreignLanguage,
          correct: result.correct,
          total: result.total,
          createdAt: createdAt.toISOString(),
        })),
      },
      essays: {
        corrected: essays[0]?.count ?? 0,
        byRubric: [...new Set(essays.map((e) => e.result.rubric.id))].map((rubricId) => ({
          rubricId,
          recent: essays.filter((e) => e.result.rubric.id === rubricId).map(({ id, result, createdAt }) => ({ essayId: id, total: result.total, criteria: result.criteria, createdAt: createdAt.toISOString() })),
        })),
      },
      focus: {
        days: lastDays.slice(-FOCUS_DAYS).map((date) => ({ date, focusSeconds: focusByDay.get(date)?.focusSeconds ?? 0, sessions: focusByDay.get(date)?.sessions ?? 0 })),
        last30DaysSeconds: focus.reduce((n, f) => n + f.focusSeconds, 0),
      },
      reviewDueCount: accuracy.reduce((n, r) => n + r.reviewDue, 0),
      asOf: latestAsOf([...accuracy, ...mockExams, ...essays, ...focus], at),
    };
  };
}
