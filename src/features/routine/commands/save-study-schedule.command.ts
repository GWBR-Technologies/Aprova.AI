import type { QueryClient } from '@tanstack/react-query';

import type { SaveStudySchedulePayload } from '@contracts/commands/save-study-schedule.command';
import type { StudyScheduleView } from '@contracts/queries/get-study-schedule.query';

import { deliverCommand, type Delivery } from '@/core/outbox/commands';
import { saveViewCopy } from '@/core/storage/view-copy';

import { STUDY_SCHEDULE_COPY, studyScheduleKey } from '../queries/use-study-schedule.query';

export async function saveStudySchedule(client: QueryClient, userId: string, payload: SaveStudySchedulePayload): Promise<Delivery> {
  const delivery = await deliverCommand(userId, 'save-study-schedule', payload);
  if (delivery !== 'failed') {
    const queryKey = studyScheduleKey(userId);
    await client.cancelQueries({ queryKey });
    const saved = client.setQueryData<StudyScheduleView>(queryKey, (old) => old && { ...old, ...payload });
    if (saved) saveViewCopy(userId, STUDY_SCHEDULE_COPY, saved);
  }
  return delivery;
}
