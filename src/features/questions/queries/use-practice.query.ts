import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import type { PracticeQuestionsView } from '@contracts/queries/get-practice-questions.query';
import type { ExamId, StudyArea } from '@contracts/queries/get-study-profile.query';
import type { TopicListView } from '@contracts/queries/get-topic-list.query';

import { apiGet } from '@/core/api/http';

export type PracticeFilter = { exam: ExamId; area?: StudyArea; topicId?: string };

// Conteúdo publicado muda pouco.
const STALE_TIME_MS = 5 * 60_000;

/** Temas com ao menos uma questão para treino no vestibular. */
export function useTopicList(exam: ExamId) {
  return useQuery({
    queryKey: ['topics', exam],
    queryFn: () => apiGet<TopicListView>(`/v1/topics?exam=${exam}`),
    staleTime: STALE_TIME_MS,
  });
}

/** Questões do treino, das provas mais recentes para as mais antigas, em páginas. */
export function usePracticeQuestions({ exam, area, topicId }: PracticeFilter) {
  return useInfiniteQuery({
    queryKey: ['practice', exam, area ?? null, topicId ?? null],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const params = [`exam=${exam}`];
      if (area) params.push(`area=${area}`);
      if (topicId) params.push(`topicId=${topicId}`);
      if (pageParam) params.push(`after=${encodeURIComponent(pageParam)}`);
      return apiGet<PracticeQuestionsView>(`/v1/questions?${params.join('&')}`);
    },
    getNextPageParam: (last) => last.nextAfter ?? undefined,
    // A lista não muda no meio do treino; uma visita nova busca de novo.
    staleTime: Infinity,
    gcTime: 0,
  });
}
