import type { ForeignLanguage, OptionId } from '../queries/get-exam-paper-questions.query.ts';

/** O simulado fica no aparelho até a conclusão; só este comando vai ao servidor. */
export type CompleteMockExamPayload = {
  mockExamId: string; // UUID gerado no app
  paperId: string;
  foreignLanguage: ForeignLanguage | null; // escolhida ao começar; null só em prova sem língua estrangeira
  startedAt: string; // ISO 8601 em UTC
  finishedAt: string; // ISO 8601 em UTC
  answers: { questionId: string; selectedOption: OptionId | null }[]; // em branco: null ou ausente
};
