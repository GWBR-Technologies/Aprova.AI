import type { ContentStatus } from './essay-theme.port.ts';

import type { ContentBlock, ExamPaper, ForeignLanguage, OptionId, Question } from '@contracts/queries/get-exam-paper-questions.query.ts';
import type { ExamId, StudyArea } from '@contracts/queries/get-study-profile.query.ts';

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

export type AnsweredQuestion = CurrentAnswerKey & { id: string; exam: ExamId; area: StudyArea; subject: string | null };

export interface ExamPaperCatalog {
  /** Devolve também a prova retirada. */
  find(id: string): Promise<ExamPaperRecord | null>;
  /** Impede que uma versão nova da prova seja publicada até o fim da transação. */
  lockForGrading(id: string): Promise<ExamPaperRecord | null>;
  /** Questões da versão publicada, com o gabarito vigente. */
  publishedQuestions(paperId: string): Promise<QuestionRecord[]>;
  /** Todas as questões que a prova já teve, com o gabarito vigente. */
  gradableQuestions(paperId: string): Promise<GradableQuestion[]>;
  /**
   * Questões já respondidas, mesmo as que saíram do acervo, com o gabarito vigente. Impede que uma versão
   * nova das provas delas seja publicada até o fim da transação.
   */
  lockAnswered(questionIds: string[]): Promise<AnsweredQuestion[]>;
  /**
   * Alternativas da questão; null se ela ou a versão do gabarito não existir. Vale também para a retirada: as
   * questões ficam no app, e o aluno pode ter respondido sem conexão antes de saber da retirada.
   */
  answerableOptions(questionId: string, answerKeyVersion: number): Promise<OptionId[] | null>;
}
