import { addDays, localDay } from './local-day.ts';

/** Dias até rever a questão: depois do erro, do primeiro acerto e do segundo. O terceiro acerto a tira da fila. */
export const REVIEW_INTERVAL_DAYS = [1, 3, 7] as const;

export type QuestionProgress<Option> = {
  selectedOption: Option; // da última resposta
  answeredAt: Date;
  correct: boolean | null; // nulo: questão anulada, que não conta
  streak: number; // acertos seguidos, cada um na data de revisão ou depois
  timesWrong: number;
  lastWrongAt: Date | null;
  dueOn: string | null; // 'AAAA-MM-DD' em America/Sao_Paulo; nulo: fora da fila de revisão
};

/**
 * Estado de uma questão para um aluno, refeito a partir de todas as respostas, em ordem de horário. Por
 * não somar sobre o estado anterior, aceita resposta que chega atrasada e troca de gabarito.
 */
export function foldAnswers<Option>(answers: { selectedOption: Option; answeredAt: Date }[], correctOption: Option | null): QuestionProgress<Option> | null {
  const last = answers.at(-1);
  if (!last) return null;
  let [streak, timesWrong] = [0, 0];
  let lastWrongAt: Date | null = null;
  let dueOn: string | null = null;

  for (const { selectedOption, answeredAt } of correctOption === null ? [] : answers) {
    const day = localDay(answeredAt);
    if (selectedOption !== correctOption) {
      streak = 0;
      timesWrong += 1;
      lastWrongAt = answeredAt;
      dueOn = addDays(day, REVIEW_INTERVAL_DAYS[0]);
    } else if (dueOn !== null && day >= dueOn) {
      // Acertar antes da data não conta: a revisão mede se o aluno ainda lembra.
      streak += 1;
      const interval = REVIEW_INTERVAL_DAYS[streak];
      dueOn = interval === undefined ? null : addDays(day, interval);
    }
  }
  return { ...last, correct: correctOption === null ? null : last.selectedOption === correctOption, streak, timesWrong, lastWrongAt, dueOn };
}
