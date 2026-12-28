import { useQuery } from '@tanstack/react-query';

import { library } from '@/core/content/instance';
import { contentQueryKey, type QuestionSummary } from '@/core/content/library';
import { progressKey, readProgress, refreshProgress, reviewQueue, type ProgressEntry } from '@/core/study/progress';

/** O que o aluno já respondeu. Sem alcançar o servidor, vale o que está no aparelho. */
export function useProgress(userId: string) {
  return useQuery({
    queryKey: progressKey(userId),
    queryFn: async () => {
      await refreshProgress(userId).catch(() => undefined);
      return readProgress(userId);
    },
    networkMode: 'always',
    refetchOnReconnect: 'always',
    staleTime: 30_000,
  });
}

export type ReviewItem = QuestionSummary & { review: NonNullable<ProgressEntry['review']> };

/** Vencidas até hoje com o resumo de cada questão; as retiradas e anuladas saem. */
export async function dueItems(entries: ProgressEntry[]): Promise<ReviewItem[]> {
  const due = reviewQueue(entries, Date.now()).due;
  const reviews = new Map(due.flatMap(({ questionId, review }) => (review ? [[questionId, review] as const] : [])));
  const questions = await library.questionSummaries(due.map((entry) => entry.questionId));
  return questions.flatMap((question) => {
    const review = reviews.get(question.questionId);
    return review ? [{ ...question, review }] : [];
  });
}

/** A fila de hoje, montada no aparelho. */
export function useReviewQueue(userId: string) {
  const progress = useProgress(userId);
  const entries = progress.data;
  const items = useQuery({
    queryKey: [...contentQueryKey, 'review', userId, progress.dataUpdatedAt],
    queryFn: () => dueItems(entries ?? []),
    enabled: entries !== undefined,
    networkMode: 'always',
    placeholderData: (previous) => previous,
  });
  const { later, mastered } = reviewQueue(entries ?? [], progress.dataUpdatedAt);

  return {
    items: items.data,
    later,
    mastered,
    isError: progress.isError || items.isError,
    retry: () => void (progress.isError ? progress.refetch() : items.refetch()),
  };
}
