import { useQuery } from '@tanstack/react-query';

import type { RecordRoutineProgressPayload } from '@contracts/commands/record-routine-progress.command';
import type { FocusSummaryView } from '@contracts/queries/get-focus-summary.query';

import { apiGet } from '@/core/api/http';
import { pendingPayloads } from '@/core/outbox/commands';

import { addSession } from './focus-summary';

/** A projeção é assíncrona: logo depois de gravar, uma nova leitura ainda não teria a sessão. */
const STALE_MS = 30_000;

export const focusSummaryKey = (userId: string) => ['focus-summary', userId] as const;

export function useFocusSummary(userId: string) {
  return useQuery({
    queryKey: focusSummaryKey(userId),
    queryFn: async () => {
      const view = await apiGet<FocusSummaryView>('/v1/me/focus-summary');
      // Só o que ainda não saiu do aparelho: o que está sendo enviado pode já ter sido contado.
      const pending = await pendingPayloads<RecordRoutineProgressPayload>(userId, 'record-routine-progress', [
        'queued-locally',
      ]);
      return pending.reduce(addSession, view);
    },
    staleTime: STALE_MS,
  });
}
