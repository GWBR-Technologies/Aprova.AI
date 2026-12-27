import type { ContentBlock, OptionId, Question } from './get-exam-paper-questions.query.ts';
import type { ExamId, StudyArea } from './get-study-profile.query.ts';

export type PracticeQuestionsRequest = {
  exam: ExamId;
  area?: StudyArea;
  topicId?: string;
  after?: string; // nextAfter da página anterior
  limit?: number; // de 1 a 50; padrão 20
};

/** O gabarito vai junto porque a tela mostra certo ou errado na hora, inclusive sem conexão. */
export type PracticeQuestion = Question & {
  year: number;
  stage: string;
  correctOption: OptionId;
  answerKeyVersion: number;
  explanation: ContentBlock[] | null; // null: a tela esconde a explicação
};

/** Questões anuladas ficam de fora, porque não há resposta certa para mostrar. */
export type PracticeQuestionsView = {
  items: PracticeQuestion[]; // das provas mais recentes para as mais antigas
  nextAfter: string | null; // cursor opaco
  asOf: string; // ISO 8601 em UTC
};
