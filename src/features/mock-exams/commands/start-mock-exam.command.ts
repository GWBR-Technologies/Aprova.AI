import * as Crypto from 'expo-crypto';

import type { ExamPaper, ForeignLanguage, Question } from '@contracts/queries/get-exam-paper-questions.query';

import { clearExamAssets, downloadAssets } from '@/core/content/assets';
import { clearAttempt, startAttempt } from '@/core/storage/mock-attempt';

import { imageIdsOf, questionsFor } from '../queries/attempt.mapper';

export type StartMockExamInput = {
  userId: string;
  paper: ExamPaper;
  questions: Question[];
  foreignLanguage: ForeignLanguage | null;
  onProgress: (done: number, total: number) => void;
};

/** Baixa todas as imagens antes de o cronômetro começar, para a prova não depender da conexão. */
export async function startMockExam({ userId, paper, questions, foreignLanguage, onProgress }: StartMockExamInput) {
  const chosen = questionsFor(questions, foreignLanguage);
  await downloadAssets(imageIdsOf(chosen), 'exam', onProgress);
  startAttempt(userId, {
    mockExamId: Crypto.randomUUID(),
    paper,
    questions: chosen,
    foreignLanguage,
    startedAt: new Date().toISOString(),
  });
}

/** Apaga o simulado em andamento e as imagens dele. */
export function discardMockExam(userId: string) {
  clearAttempt(userId);
  clearExamAssets();
}
