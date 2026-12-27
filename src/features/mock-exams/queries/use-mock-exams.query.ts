import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import type { ExamPaperListView } from '@contracts/queries/get-exam-paper-list.query';
import type { ExamPaperQuestionsView } from '@contracts/queries/get-exam-paper-questions.query';
import type { MockExamHistoryView } from '@contracts/queries/get-mock-exam-history.query';
import type { MockExamView } from '@contracts/queries/get-mock-exam-result.query';
import type { ExamId } from '@contracts/queries/get-study-profile.query';

import { ApiRequestError } from '@/core/api/errors';
import { apiGet } from '@/core/api/http';
import { nextPollInterval } from '@/core/events/poll-interval';
import { getOutboxRowByResource, listOutbox } from '@/core/outbox/instance';
import type { OutboxState } from '@/core/outbox/outbox';
import { loadAttempt } from '@/core/storage/mock-attempt';

const STALE_TIME_MS = 5 * 60_000;

export const attemptKey = (userId: string) => ['mock-attempt', userId] as const;
export const historyKey = (userId: string) => ['mock-exams', userId] as const;
export const localHistoryKey = (userId: string) => ['mock-exams-local', userId] as const;

/** Provas que podem ser feitas como simulado, da mais recente para a mais antiga. */
export function useExamPapers(exam: ExamId) {
  return useQuery({
    queryKey: ['exam-papers', exam],
    queryFn: () => apiGet<ExamPaperListView>(`/v1/exam-papers?exam=${exam}`),
    staleTime: STALE_TIME_MS,
  });
}

export function useExamPaper(paperId: string) {
  return useQuery({
    queryKey: ['exam-paper', paperId],
    queryFn: () => apiGet<ExamPaperQuestionsView>(`/v1/exam-papers/${paperId}/questions`),
    staleTime: STALE_TIME_MS,
  });
}

/** O simulado em andamento é do aparelho: a leitura não depende de conexão. */
export function useAttempt(userId: string) {
  return useQuery({
    queryKey: attemptKey(userId),
    queryFn: () => loadAttempt(userId),
    networkMode: 'always',
    staleTime: 0,
  });
}

export type LocalMockExam = { mockExamId: string; createdAt: number; state: OutboxState };

/** Simulados concluídos neste aparelho que o servidor talvez ainda não liste. */
export function useLocalMockExams(userId: string) {
  return useQuery({
    queryKey: localHistoryKey(userId),
    networkMode: 'always',
    staleTime: 0,
    queryFn: async (): Promise<LocalMockExam[]> =>
      (await listOutbox(userId)).flatMap((row) =>
        row.route === 'complete-mock-exam' && row.resourceId
          ? [{ mockExamId: row.resourceId, createdAt: row.createdAt, state: row.state }]
          : [],
      ),
  });
}

export function useMockExamHistory(userId: string) {
  return useInfiniteQuery({
    queryKey: historyKey(userId),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      apiGet<MockExamHistoryView>(`/v1/me/mock-exams${pageParam ? `?before=${encodeURIComponent(pageParam)}` : ''}`),
    getNextPageParam: (last) => last.nextBefore ?? undefined,
  });
}

/**
 * `GetMockExamResult`. Enquanto o envio está neste aparelho, ou logo depois do `202`, o `404` é o
 * servidor ainda sem o resultado (`null`); sem registro local, é um simulado que não existe.
 */
export function useMockExamResult(userId: string, mockExamId: string) {
  return useQuery({
    queryKey: ['mock-exam', mockExamId],
    queryFn: async (): Promise<MockExamView | null> => {
      try {
        return await apiGet<MockExamView>(`/v1/mock-exams/${mockExamId}`);
      } catch (error) {
        if (error instanceof ApiRequestError && error.status === 404) {
          if (await getOutboxRowByResource(userId, mockExamId)) return null;
        }
        throw error;
      }
    },
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === 'completed' || status === 'failed') return false;
      return nextPollInterval(query.state.dataUpdateCount + query.state.errorUpdateCount);
    },
  });
}
