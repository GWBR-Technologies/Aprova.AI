import { useQuery } from '@tanstack/react-query';

import type { SaveStudySchedulePayload } from '@contracts/commands/save-study-schedule.command';
import type { StudyScheduleView } from '@contracts/queries/get-study-schedule.query';

import { apiGet } from '@/core/api/http';
import { pendingPayloads } from '@/core/outbox/commands';

/** A projeção é assíncrona: logo depois de salvar, uma nova leitura ainda traria o valor antigo. */
const STALE_MS = 30_000;

export const studyScheduleKey = (userId: string) => ['study-schedule', userId] as const;

export function useStudySchedule(userId: string, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: studyScheduleKey(userId),
    enabled,
    queryFn: async () => {
      const view = await apiGet<StudyScheduleView>('/v1/me/study-schedule');
      // Salvar substitui o cronograma inteiro: o último envio pendente é o que vale.
      const pending = await pendingPayloads<SaveStudySchedulePayload>(userId, 'save-study-schedule');
      return { ...view, ...pending.at(-1) };
    },
    staleTime: STALE_MS,
  });
}
