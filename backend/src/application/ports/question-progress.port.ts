import type { QuestionProgress } from '../../domain/study/question-progress.ts';

import type { OptionId } from '@contracts/queries/get-exam-paper-questions.query.ts';
import type { ExamId, StudyArea } from '@contracts/queries/get-study-profile.query.ts';

export type AnsweredQuestions = { userId: string; questionIds: string[] };

/** Respostas de treino e de simulados corrigidos. Em branco não é resposta. */
export interface AnswerHistory {
  /** Impede que dois eventos do mesmo aluno refaçam o estado ao mesmo tempo, até o fim da transação. */
  lock(userId: string): Promise<void>;
  ofPracticeAnswer(answerId: string): Promise<AnsweredQuestions | null>;
  ofMockExam(mockExamId: string): Promise<AnsweredQuestions | null>;
  /** Da mais antiga para a mais nova; sem `questionIds`, todas as do aluno. */
  answers(userId: string, questionIds: string[] | null): Promise<{ questionId: string; selectedOption: OptionId; answeredAt: Date }[]>;
  /** Alunos com alguma resposta, em ordem de id. */
  respondents(after: string | null, limit: number): Promise<string[]>;
}

/** Área e matéria são copiadas para as contagens sobreviverem à retirada da prova. */
export type QuestionProgressRow = QuestionProgress<OptionId> & {
  questionId: string;
  exam: ExamId;
  area: StudyArea;
  subject: string | null;
  answerKeyVersion: number;
};

export interface QuestionProgressWriter {
  /** Troca o estado das questões pedidas, ou de todas as do aluno; a que não estiver em `rows` é apagada. */
  replace(userId: string, questionIds: string[] | null, rows: QuestionProgressRow[]): Promise<void>;
  /** Leva a área e a matéria da versão publicada para o que já foi respondido. */
  syncSubjects(paperId: string): Promise<void>;
  /** Alunos com estado calculado por um gabarito anterior ao publicado. */
  outdated(paperId: string, limit: number): Promise<AnsweredQuestions[]>;
}

export interface QuestionProgressReadStore {
  /** Questões respondidas pelo aluno, em ordem de `questionId`, que é também o cursor. */
  answered(userId: string, page: { after: string | null; limit: number }): Promise<(QuestionProgressRow & { asOf: Date })[]>;
}
