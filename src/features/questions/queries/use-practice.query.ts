// O treino lê o acervo guardado no aparelho: funciona sem conexão.
import { useQuery } from '@tanstack/react-query';

import type { ExamId } from '@contracts/queries/get-study-profile.query';

import { library } from '@/core/content/instance';
import { contentQueryKey, type PracticeFilter, type QuestionRef } from '@/core/content/library';
import { readProgress } from '@/core/study/progress';

import { dueItems } from './use-progress.query';

export type { PracticeFilter };

// Só muda com uma sincronização, que invalida o prefixo.
const local = { networkMode: 'always', staleTime: Infinity } as const;

/** Temas com ao menos uma questão para treino no vestibular. */
export function useTopicList(exam: ExamId) {
  return useQuery({ queryKey: [...contentQueryKey, 'topics', exam], queryFn: () => library.topics(exam), ...local });
}

export type PracticeRef = QuestionRef & { answered: boolean };

/** Revisão de erros em vez de treino: as vencidas, começando pela escolhida. */
export type ReviewStart = { startId?: string };

async function practiceRefs(userId: string, filter: PracticeFilter): Promise<PracticeRef[]> {
  const [refs, progress] = await Promise.all([
    library.practiceQuestions(filter),
    // Sem o progresso, nenhuma questão é pulada.
    readProgress(userId).catch(() => []),
  ]);
  const answered = new Set(progress.map((entry) => entry.questionId));
  return refs.map((ref) => ({ ...ref, answered: answered.has(ref.questionId) }));
}

async function reviewRefs(userId: string, { area }: PracticeFilter, { startId }: ReviewStart): Promise<PracticeRef[]> {
  const items = (await dueItems(await readProgress(userId))).filter((item) => !area || item.area === area);
  const start = Math.max(
    items.findIndex((item) => item.questionId === startId),
    0,
  );
  return [...items.slice(start), ...items.slice(0, start)].map(({ questionId, requiresConnection }) => ({
    questionId,
    requiresConnection,
    answered: false,
  }));
}

/**
 * A lista do treino, só com identificadores. Fica fora do prefixo do acervo: não muda no meio do
 * treino, e uma visita nova lê de novo.
 */
export function usePracticeList(userId: string, filter: PracticeFilter, review: ReviewStart | null) {
  const { exam, area, topicId } = filter;
  return useQuery({
    queryKey: ['practice', userId, review ? ['review', review.startId ?? null] : exam, area ?? null, topicId ?? null],
    queryFn: () => (review ? reviewRefs(userId, filter, review) : practiceRefs(userId, filter)),
    ...local,
    gcTime: 0,
  });
}

/** O texto da questão aberta. `null`: foi retirada do acervo. */
export function usePracticeQuestion(questionId: string | null) {
  return useQuery({
    queryKey: [...contentQueryKey, 'question', questionId],
    queryFn: () => (questionId === null ? null : library.practiceQuestion(questionId)),
    enabled: questionId !== null,
    ...local,
  });
}
