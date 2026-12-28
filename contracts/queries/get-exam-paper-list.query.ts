import type { ExamPaper } from './get-exam-paper-questions.query.ts';

/** Provas que podem ser feitas como simulado, da mais recente para a mais antiga. */
export type ExamPaperListView = {
  items: ExamPaper[];
  asOf: string; // ISO 8601 em UTC
};
