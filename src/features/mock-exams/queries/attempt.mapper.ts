import type { CompleteMockExamPayload } from '@contracts/commands/complete-mock-exam.command';
import type { PackQuestion } from '@contracts/content/content-pack';
import type { ExamPaper, ForeignLanguage, Question } from '@contracts/queries/get-exam-paper-questions.query';

import { Vestibulares } from '@/constants/theme';
import type { MockAttempt } from '@/core/storage/mock-attempt';

export const LanguageLabels: Record<ForeignLanguage, string> = { en: 'Inglês', es: 'Espanhol' };

export function paperTitle(paper: ExamPaper): string {
  const parts = [`${Vestibulares[paper.exam].label} ${paper.year}`, paper.stage];
  if (paper.application !== 'regular') parts.push(paper.application);
  return parts.join(' · ');
}

export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours === 0) return `${minutes}min`;
  return minutes === 0 ? `${hours}h` : `${hours}h${String(minutes).padStart(2, '0')}`;
}

/** O acervo traz o gabarito para o treino. O simulado guarda a questão sem ele. */
export function withoutAnswerKey(question: PackQuestion): Question {
  const { questionId, paperId, number, foreignLanguage, area, subject, topicId, statement, options, sourceUrl, credit } = question;
  return { questionId, paperId, number, foreignLanguage, area, subject, topicId, statement, options, sourceUrl, credit };
}

/** Línguas que a prova oferece; vazio quando não há questões de língua estrangeira. */
export function languagesOf(questions: Question[]): ForeignLanguage[] {
  return (['en', 'es'] as const).filter((language) => questions.some((q) => q.foreignLanguage === language));
}

/** As questões que o aluno responde: as comuns e as da língua escolhida, por número. */
export function questionsFor(questions: Question[], language: ForeignLanguage | null): Question[] {
  return questions
    .filter((q) => q.foreignLanguage === null || q.foreignLanguage === language)
    .sort((a, b) => a.number - b.number);
}

export function imageIdsOf(questions: Question[]): string[] {
  const blocks = questions.flatMap((q) => [...q.statement, ...q.options.flatMap((option) => option.content)]);
  return [...new Set(blocks.flatMap((block) => (block.kind === 'image' ? [block.assetId] : [])))];
}

export const blankCount = (attempt: MockAttempt) => attempt.questions.filter((q) => !attempt.answers[q.questionId]).length;

export function completionPayload(attempt: MockAttempt, finishedAt: Date): CompleteMockExamPayload {
  return {
    mockExamId: attempt.mockExamId,
    paperId: attempt.paper.paperId,
    foreignLanguage: attempt.foreignLanguage,
    startedAt: attempt.startedAt,
    // O servidor recusa um fim antes do começo, o que um ajuste do relógio do aparelho produziria.
    finishedAt: new Date(Math.max(finishedAt.getTime(), Date.parse(attempt.startedAt))).toISOString(),
    answers: attempt.questions.map((q) => ({ questionId: q.questionId, selectedOption: attempt.answers[q.questionId] ?? null })),
  };
}
