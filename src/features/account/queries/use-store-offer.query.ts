import { useQuery } from '@tanstack/react-query';

import { loadStoreOffer } from '@/core/billing/store';

/** Os planos como a loja os informa; `null` quando ela não oferece os dois. */
export function useStoreOffer(userId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['store-offer', userId],
    queryFn: () => loadStoreOffer(userId),
    enabled,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}
