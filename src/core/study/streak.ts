// Sequência de dias (spec de sequência, §2 e §3): a última resposta do servidor somada ao que este
// aparelho fez depois dela, pela mesma regra. É o que mantém o número certo sem conexão.
import { useQuery } from '@tanstack/react-query';

import type { AnswerQuestionPayload } from '@contracts/commands/answer-question.command';
import type { RecordRoutineProgressPayload } from '@contracts/commands/record-routine-progress.command';
import type { SubmitEssayPayload } from '@contracts/commands/submit-essay.command';
import type { StudyStreakView } from '@contracts/queries/get-study-streak.query';

import { STUDY_DAY } from '@/constants/study-day';
import { apiGet } from '@/core/api/http';
import { pendingCommands } from '@/core/outbox/commands';
import { deviceCopyOptions, fetchWithCopy } from '@/core/storage/view-copy';

import { readProgress } from './progress';

// America/Sao_Paulo é UTC-3 o ano todo desde o fim do horário de verão (2019).
const SAO_PAULO_OFFSET_MS = -3 * 60 * 60_000;
const DAY_MS = 86_400_000;

export const streakKey = (userId: string) => ['study-streak', userId] as const;

/** O que o aparelho sabe. Um simulado só conta depois de corrigido, então não entra aqui. */
export type LocalActivity = {
  /** `unsent`: ainda na fila, então a resposta do servidor não a contou, seja de quando for. */
  answers: { questionId: string; answeredAt: string; unsent?: boolean }[];
  /** Sessões de foco ainda não enviadas, com a hora em que terminaram. */
  focus: { endedAt: number; seconds: number }[];
  /** Hora dos envios de redação ainda não confirmados. */
  essays: string[];
};

const dayOf = (time: number) => new Date(time + SAO_PAULO_OFFSET_MS).toISOString().slice(0, 10);
const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

export function mergeStreak(view: StudyStreakView, activity: LocalActivity, now: number): StudyStreakView {
  const asOf = Date.parse(view.asOf);
  const asOfDay = dayOf(asOf);
  const today = dayOf(now);
  const answered = activity.answers.filter((answer) => answer.unsent || Date.parse(answer.answeredAt) > asOf);

  const totalsOf = (day: string) => {
    // As quantidades do servidor são do dia em que ele respondeu.
    const base = day === asOfDay ? view.today : { questions: 0, focusSeconds: 0, done: false };
    const distinct = new Set(answered.filter((answer) => dayOf(Date.parse(answer.answeredAt)) === day).map((answer) => answer.questionId));
    const questions = base.questions + distinct.size;
    const focusSeconds = activity.focus
      .filter((session) => dayOf(session.endedAt) === day)
      .reduce((total, session) => total + session.seconds, base.focusSeconds);
    const essay = activity.essays.some((issuedAt) => dayOf(Date.parse(issuedAt)) === day);
    const done = base.done || essay || questions >= STUDY_DAY.questions || focusSeconds >= STUDY_DAY.focusSeconds;
    return { questions, focusSeconds, done };
  };

  let { current, longest } = view;
  // Último dia estudado segundo o servidor: o da resposta dele, ou a véspera.
  let last = view.today.done ? asOfDay : view.current > 0 ? addDays(asOfDay, -1) : null;
  for (let day = asOfDay; day <= today; day = addDays(day, 1)) {
    if (day === last || !totalsOf(day).done) continue;
    current = last === addDays(day, -1) ? current + 1 : 1;
    longest = Math.max(longest, current);
    last = day;
  }
  if (last !== today && last !== addDays(today, -1)) current = 0;

  const known = new Map(view.week.map(({ date, studied }) => [date, studied]));
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(today, index - 6);
    return { date, studied: known.get(date) === true || (date >= asOfDay && totalsOf(date).done) };
  });

  return { current, longest, today: totalsOf(today), week, asOf: view.asOf };
}

// Só o que ainda não saiu do aparelho: o que está sendo enviado pode já ter sido contado.
const UNSENT = ['queued-locally'] as const;

async function readActivity(userId: string): Promise<LocalActivity> {
  const [progress, queued, sessions, essays] = await Promise.all([
    readProgress(userId),
    pendingCommands<AnswerQuestionPayload>(userId, 'answer-question', UNSENT),
    pendingCommands<RecordRoutineProgressPayload>(userId, 'record-routine-progress', UNSENT),
    pendingCommands<SubmitEssayPayload>(userId, 'submit-essay', UNSENT),
  ]);
  return {
    answers: [
      ...progress.map(({ questionId, answeredAt }) => ({ questionId, answeredAt })),
      ...queued.map(({ issuedAt, payload }) => ({ questionId: payload.questionId, answeredAt: issuedAt, unsent: true })),
    ],
    // A sessão conta no dia em que terminou: o início mais o foco e as pausas.
    focus: sessions.map(({ payload }) => ({
      endedAt: Date.parse(payload.startedAt) + (payload.focusSeconds + payload.breakSeconds) * 1000,
      seconds: payload.focusSeconds,
    })),
    essays: essays.map((command) => command.issuedAt),
  };
}

export async function fetchStudyStreak(userId: string): Promise<StudyStreakView> {
  const view = await fetchWithCopy(userId, 'study-streak', () => apiGet<StudyStreakView>('/v1/me/study-streak'));
  return mergeStreak(view, await readActivity(userId), Date.now());
}

export function useStudyStreak(userId: string) {
  return useQuery({ queryKey: streakKey(userId), queryFn: () => fetchStudyStreak(userId), ...deviceCopyOptions });
}
