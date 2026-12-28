import { localDay } from '../../domain/study/local-day.ts';
import type { Tx } from '../ports/unit-of-work.port.ts';

import type { RoutineProgressRecorded } from '@contracts/events/routine.event.ts';

const CONSUMER = 'focus-daily';

/**
 * Soma a sessão no dia em que ela começou. Por ser um acumulador, registra o eventId na mesma
 * transação: uma reentrega não conta a sessão de novo (§11.1 do guia).
 */
export async function projectFocusDaily(tx: Tx, event: RoutineProgressRecorded): Promise<boolean> {
  const session = await tx.routineProgress.find(event.payload.progressId);
  if (!session) return false;
  if (!(await tx.processedEvents.claim(CONSUMER, event.eventId))) return false;
  await tx.studyReadModels.addFocusSession({
    userId: session.userId,
    day: localDay(session.startedAt),
    method: session.method,
    focusSeconds: session.focusSeconds,
    completed: session.completed,
  });
  return true;
}
