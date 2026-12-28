import { useQuery } from '@tanstack/react-query';

import type { EntitlementsView } from '@contracts/queries/get-entitlements.query';

import { apiGet } from '@/core/api/http';

/**
 * Plano e cota vêm sempre do servidor. A chave é a mesma da redação (um contexto não importa o
 * outro), para as duas telas compartilharem o cache e as invalidações por aviso de correção.
 */
export function usePlan(userId: string, { pollUntilPremiumMs = false }: { pollUntilPremiumMs?: number | false } = {}) {
  return useQuery({
    queryKey: ['entitlements', userId],
    queryFn: () => apiGet<EntitlementsView>('/v1/me/entitlements'),
    staleTime: 0,
    // Depois de uma compra, pergunta de novo até o servidor confirmar o Premium.
    refetchInterval: (query) => (query.state.data?.plan === 'PREMIUM' ? false : pollUntilPremiumMs),
  });
}
