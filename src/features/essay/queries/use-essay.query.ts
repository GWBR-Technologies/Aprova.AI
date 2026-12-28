import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { EssayView } from '@contracts/queries/get-essay.query';

import { ApiRequestError } from '@/core/api/errors';
import { apiGet } from '@/core/api/http';
import { nextPollInterval } from '@/core/events/poll-interval';
import { getOutboxRowByResource } from '@/core/outbox/instance';
import { useOutboxOfResource } from '@/core/outbox/use-resource-row';

import { deriveEssayScreenState, type EssayScreenState } from './essay.mapper';
import { essayQueryKey } from './query-keys';

/**
 * `GetEssay`. O `404` logo depois do `202` é a projeção ainda não aplicada: só vira "em
 * processamento" (`null`) quando este aparelho tem a linha do outbox (§7.3); sem ela, é erro.
 */
export function useEssay(userId: string, essayId: string) {
  return useQuery({
    queryKey: essayQueryKey(essayId),
    queryFn: async (): Promise<EssayView | null> => {
      try {
        return await apiGet<EssayView>(`/v1/essays/${essayId}`);
      } catch (error) {
        if (error instanceof ApiRequestError && error.status === 404) {
          const local = await getOutboxRowByResource(userId, essayId);
          if (local?.state === 'received') return null;
        }
        throw error;
      }
    },
    // O app em segundo plano não consulta (padrão do TanStack Query); quem avisa é o push.
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === 'completed' || status === 'failed') return false;
      return nextPollInterval(query.state.dataUpdateCount + query.state.errorUpdateCount);
    },
  });
}

/** Combina outbox e consulta no estado único da tela de acompanhamento. */
export function useEssayScreenState(userId: string, essayId: string): EssayScreenState {
  const outbox = useOutboxOfResource(userId, essayId);
  const query = useEssay(userId, essayId);
  const queryState = useQueryClient().getQueryState(essayQueryKey(essayId));
  const view = query.isSuccess ? query.data : undefined;
  const received = outbox?.state === 'received';
  const pollingStopped =
    query.isFetched &&
    !query.isFetching &&
    view?.status !== 'completed' &&
    view?.status !== 'failed' &&
    nextPollInterval((queryState?.dataUpdateCount ?? 0) + (queryState?.errorUpdateCount ?? 0)) === false;

  return deriveEssayScreenState({
    outbox: outbox ? { state: outbox.state, lastErrorCode: outbox.lastErrorCode } : null,
    // Enquanto o envio não chegou ao servidor, a consulta ainda não tem o que mostrar.
    view: outbox && !received && outbox.state !== 'failed' ? undefined : view,
    pollingStopped,
  });
}
