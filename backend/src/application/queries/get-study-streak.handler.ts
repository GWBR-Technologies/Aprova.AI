import type { StudyDayReadStore } from '../ports/study-day.port.ts';
import { latestAsOf } from './latest-as-of.ts';

import type { StudyStreakView } from '@contracts/queries/get-study-streak.query.ts';

type StudyDays = Awaited<ReturnType<StudyDayReadStore['all']>>;

/** `dayOf` e `streakOf` vêm da composição, porque consultas não importam o domínio. */
type Deps = {
  reads: StudyDayReadStore;
  now: () => Date;
  dayOf: (at: Date) => string;
  streakOf: (days: StudyDays, today: string) => Omit<StudyStreakView, 'asOf'>;
};

/** A sequência é calculada na leitura, porque muda com a virada do dia, sem evento nenhum. */
export function makeGetStudyStreakHandler({ reads, now, dayOf, streakOf }: Deps) {
  return async (userId: string): Promise<StudyStreakView> => {
    const at = now();
    const days = await reads.all(userId);
    return { ...streakOf(days, dayOf(at)), asOf: latestAsOf(days, at) };
  };
}
