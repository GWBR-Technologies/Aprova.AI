import { useQuery } from '@tanstack/react-query';

import type { PerformanceSummaryView } from '@contracts/queries/get-performance-summary.query';

import { apiGet } from '@/core/api/http';

/** Calculado no servidor: só existe com conexão. */
export function usePerformance(userId: string) {
  return useQuery({
    queryKey: ['performance', userId],
    queryFn: () => apiGet<PerformanceSummaryView>('/v1/me/performance'),
    staleTime: 30_000,
  });
}
