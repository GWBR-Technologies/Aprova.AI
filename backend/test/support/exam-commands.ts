import { randomUUID } from 'node:crypto';

import type { AnswerQuestionPayload } from '@contracts/commands/answer-question.command.ts';
import type { CompleteMockExamPayload } from '@contracts/commands/complete-mock-exam.command.ts';

export const answerTo = (questionId: string, over: Partial<AnswerQuestionPayload> = {}): AnswerQuestionPayload => ({
  questionId,
  selectedOption: 'A',
  answerKeyVersion: 1,
  ...over,
});

/** Simulado de 40 minutos, em branco. */
export const mockExamOf = (paperId: string, over: Partial<CompleteMockExamPayload> = {}): CompleteMockExamPayload => ({
  mockExamId: randomUUID(),
  paperId,
  foreignLanguage: null,
  startedAt: '2026-10-31T11:00:00.000Z',
  finishedAt: '2026-10-31T11:40:00.000Z',
  answers: [],
  ...over,
});
