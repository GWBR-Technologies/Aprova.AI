import type { StudyReadStore } from '../ports/study-read-models.port.ts';

import type { StudyScheduleView } from '@contracts/queries/get-study-schedule.query.ts';

type Deps = { reads: StudyReadStore; now: () => Date };

/** Sem cronograma projetado, responde listas vazias, com o instante da leitura em asOf. */
export function makeGetStudyScheduleHandler(deps: Deps) {
  return async (userId: string): Promise<StudyScheduleView> => {
    const row = await deps.reads.schedule(userId);
    return { weekdays: row?.weekdays ?? [], blocks: row?.blocks ?? [], asOf: (row?.asOf ?? deps.now()).toISOString() };
  };
}
