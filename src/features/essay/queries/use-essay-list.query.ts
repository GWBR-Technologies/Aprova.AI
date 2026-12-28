import { useInfiniteQuery } from '@tanstack/react-query';

import type { EssayListView } from '@contracts/queries/get-essay-list.query';

import { apiGet } from '@/core/api/http';

import { essayListKey } from './query-keys';

/** Histórico de redações que o servidor já recebeu, da mais recente para a mais antiga. */
export function useEssayList(userId: string) {
  return useInfiniteQuery({
    queryKey: essayListKey(userId),
    queryFn: ({ pageParam }) =>
      apiGet<EssayListView>(pageParam ? `/v1/me/essays?before=${encodeURIComponent(pageParam)}` : '/v1/me/essays'),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextBefore,
    staleTime: 0,
  });
}
