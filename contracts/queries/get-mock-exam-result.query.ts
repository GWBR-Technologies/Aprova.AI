import type { ExamPaper, ForeignLanguage, OptionId } from './get-exam-paper-questions.query.ts';
import type { StudyArea } from './get-study-profile.query.ts';

export type MockExamStatus = 'processing' | 'completed' | 'failed';

/** Acertos, e não nota oficial nem estimada. */
export type MockExamResult = {
  paper: ExamPaper; // copiada aqui: o resultado continua legível depois que a prova é retirada
  foreignLanguage: ForeignLanguage | null;
  correct: number;
  total: number;
  byArea: { area: StudyArea; correct: number; total: number }[];
  // Na Fuvest a questão anulada conta como acerto; nos demais vestibulares ela sai do total.
  annulled: { questionId: string; number: number }[];
  // Traz também as questões em branco, com selectedOption null.
  wrong: { questionId: string; number: number; selectedOption: OptionId | null; correctOption: OptionId; answerKeyVersion: number }[];
  durationSeconds: number; // medido pelo app
  recalculated: boolean; // true: o gabarito oficial mudou depois da primeira correção
};

export type MockExamView = {
  mockExamId: string;
  status: MockExamStatus;
  result: MockExamResult | null; // preenchido quando status é completed
  createdAt: string; // ISO 8601 em UTC
  asOf: string; // ISO 8601 em UTC
};
