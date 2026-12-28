import type { QueryClient } from '@tanstack/react-query';

import type { SaveStudySchedulePayload } from '@contracts/commands/save-study-schedule.command';
import type { StudyScheduleView } from '@contracts/queries/get-study-schedule.query';

import { deliverCommand, type Delivery } from '@/core/outbox/commands';

import { studyScheduleKey } from '../queries/use-study-schedule.query';

export async function saveStudySchedule(client: QueryClient, userId: string, payload: SaveStudySchedulePayload): Promise<Delivery> {
  const delivery = await deliverCommand(userId, 'save-study-schedule', payload);
  if (delivery !== 'failed') {
    const queryKey = studyScheduleKey(userId);
    await client.cancelQueries({ queryKey });
    client.setQueryData<StudyScheduleView>(queryKey, (old) => old && { ...old, ...payload });
  }
  return delivery;
}
