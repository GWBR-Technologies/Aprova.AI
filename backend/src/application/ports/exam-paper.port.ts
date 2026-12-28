import type { ContentStatus } from './essay-theme.port.ts';

import type { ContentBlock, ExamPaper, ForeignLanguage, OptionId, Question } from '@contracts/queries/get-exam-paper-questions.query.ts';
import type { StudyArea } from '@contracts/queries/get-study-profile.query.ts';

export type ExamPaperRecord = Omit<ExamPaper, 'paperId'> & {
  id: string;
  complete: boolean; // só prova completa é oferecida como simulado
  status: ContentStatus;
  aggregateVersion: number;
};

/** Gabarito vigente da questão. */
type CurrentAnswerKey = {
  correctOption: OptionId | null; // nulo: questão anulada
  answerKeyVersion: number;
};

export type QuestionRecord = Omit<Question, 'questionId'> &
  CurrentAnswerKey & {
    id: string;
    topicName: string | null;
    explanation: ContentBlock[] | null;
  };

export type GradableQuestion = CurrentAnswerKey & {
  id: string;
  number: number;
  foreignLanguage: ForeignLanguage | null;
  area: StudyArea;
  published: boolean; // false: saiu da prova numa versão nova
};

export interface ExamPaperCatalog {
  /** Devolve também a prova retirada. */
  find(id: string): Promise<ExamPaperRecord | null>;
  /** Impede que uma versão nova da prova seja publicada até o fim da transação. */
  lockForGrading(id: string): Promise<ExamPaperRecord | null>;
  /** Questões da versão publicada, com o gabarito vigente. */
  publishedQuestions(paperId: string): Promise<QuestionRecord[]>;
  /** Todas as questões que a prova já teve, com o gabarito vigente. */
  gradableQuestions(paperId: string): Promise<GradableQuestion[]>;
  /** Alternativas de uma questão publicada; null se a questão ou a versão do gabarito não existir. */
  answerableOptions(questionId: string, answerKeyVersion: number): Promise<OptionId[] | null>;
}
