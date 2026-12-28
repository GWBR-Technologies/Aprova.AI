import type { FeedbackScreen } from '@contracts/commands/submit-feedback.command';
import type { OptionId } from '@contracts/queries/get-exam-paper-questions.query';

/** A questão sobre a qual o aluno está relatando, como ele a viu. */
export type ReportedQuestion = { questionId: string; answerKeyVersion: number; selectedOption: OptionId | null };

const SCREENS: readonly FeedbackScreen[] = ['practice', 'review', 'mock_result', 'settings'];
const OPTIONS: readonly OptionId[] = ['A', 'B', 'C', 'D', 'E'];

/** Endereço da tela de relato; sem questão, o relato é geral. */
export function feedbackHref(screen: FeedbackScreen, question?: ReportedQuestion) {
  return {
    pathname: '/relatar' as const,
    params: question
      ? {
          from: screen,
          questionId: question.questionId,
          version: String(question.answerKeyVersion),
          ...(question.selectedOption ? { selected: question.selectedOption } : {}),
        }
      : { from: screen },
  };
}

/** Lê os parâmetros da rota; o que não fizer sentido é ignorado, e o relato vira geral. */
export function readFeedbackParams(params: { from?: string; questionId?: string; version?: string; selected?: string }) {
  const screen = SCREENS.find((value) => value === params.from) ?? 'settings';
  const answerKeyVersion = Number(params.version);
  const question: ReportedQuestion | null =
    params.questionId && Number.isInteger(answerKeyVersion) && answerKeyVersion > 0
      ? {
          questionId: params.questionId,
          answerKeyVersion,
          selectedOption: OPTIONS.find((value) => value === params.selected) ?? null,
        }
      : null;
  return { screen, question };
}
