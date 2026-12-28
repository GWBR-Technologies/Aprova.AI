import { addDays } from './local-day.ts';

/** Quanto basta num dia para ele contar. Um simulado concluído ou uma redação enviada também bastam. */
export const STUDY_DAY_GOAL = { questions: 5, focusSeconds: 15 * 60 } as const;

const WEEK_DAYS = 7;

/** O que o aluno fez em um dia de America/Sao_Paulo. */
export type StudyDay = {
  day: string; // 'AAAA-MM-DD'
  questions: number; // diferentes
  focusSeconds: number;
  mockExams: number;
  essays: number;
};

const isStudied = (d: StudyDay) =>
  d.questions >= STUDY_DAY_GOAL.questions || d.focusSeconds >= STUDY_DAY_GOAL.focusSeconds || d.mockExams > 0 || d.essays > 0;

/** Sequência atual, recorde e semana, a partir de todos os dias com atividade, do mais antigo para o mais novo. */
export function studyStreak(days: StudyDay[], today: string) {
  const studied = days.filter(isStudied).map((d) => d.day);
  let [run, longest] = [0, 0];
  let last: string | null = null;
  for (const day of studied) {
    run = last !== null && day === addDays(last, 1) ? run + 1 : 1;
    longest = Math.max(longest, run);
    last = day;
  }
  // Hoje sem estudo ainda não quebra: o aluno tem até o fim do dia.
  const current = last !== null && last >= addDays(today, -1) ? run : 0;
  const { questions = 0, focusSeconds = 0 } = days.find((d) => d.day === today) ?? {};
  return {
    current,
    longest,
    today: { questions, focusSeconds, done: studied.includes(today) },
    week: Array.from({ length: WEEK_DAYS }, (_, n) => addDays(today, n + 1 - WEEK_DAYS)).map((date) => ({ date, studied: studied.includes(date) })),
  };
}
