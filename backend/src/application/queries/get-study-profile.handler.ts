import type { StudyReadStore } from '../ports/study-read-models.port.ts';

import type { StudyProfileView } from '@contracts/queries/get-study-profile.query.ts';

type Deps = { reads: StudyReadStore; now: () => Date };

/** Sem perfil projetado, responde todos os campos nulos, com o instante da leitura em asOf. */
export function makeGetStudyProfileHandler(deps: Deps) {
  return async (userId: string): Promise<StudyProfileView> => {
    const row = await deps.reads.profile(userId);
    return {
      targetExam: row?.targetExam ?? null,
      examHorizon: row?.examHorizon ?? null,
      examHorizonSetAt: row?.examHorizonSetAt?.toISOString() ?? null,
      dailyStudyMinutes: row?.dailyStudyMinutes ?? null,
      hardestArea: row?.hardestArea ?? null,
      scoreGoals: row?.scoreGoals ?? { enem: null, fuvest: null, unicamp: null },
      pushEnabled: row?.pushEnabled ?? null,
      dailyReminderEnabled: row?.dailyReminderEnabled ?? null,
      pomodoro: row?.pomodoro ?? null,
      asOf: (row?.asOf ?? deps.now()).toISOString(),
    };
  };
}
