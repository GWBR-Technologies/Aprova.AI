import type { OptionId } from '../queries/get-exam-paper-questions.query.ts';

/** Resposta de treino. A versão do gabarito é a que a tela usou para mostrar certo ou errado. */
export type AnswerQuestionPayload = {
  questionId: string;
  selectedOption: OptionId;
  answerKeyVersion: number;
};
