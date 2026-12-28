import type { QueryClient } from '@tanstack/react-query';

import type { RecordRoutineProgressPayload } from '@contracts/commands/record-routine-progress.command';
import type { FocusSummaryView } from '@contracts/queries/get-focus-summary.query';

import { newCommand } from '@/core/outbox/commands';
import { enqueueCommand } from '@/core/outbox/instance';

import { addSession } from '../queries/focus-summary';
import { focusSummaryKey } from '../queries/use-focus-summary.query';

/** Grava a sessão no outbox, que envia quando houver rede; o resumo do dia a mostra na hora. */
export async function recordFocusSession(client: QueryClient, userId: string, session: RecordRoutineProgressPayload) {
  await enqueueCommand({ userId, route: 'record-routine-progress', command: newCommand(session) });
  const queryKey = focusSummaryKey(userId);
  await client.cancelQueries({ queryKey });
  client.setQueryData<FocusSummaryView>(queryKey, (old) => old && addSession(old, session));
}
