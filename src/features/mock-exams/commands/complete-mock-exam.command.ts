import { newCommand } from '@/core/outbox/commands';
import { enqueueCommand } from '@/core/outbox/instance';
import type { MockAttempt } from '@/core/storage/mock-attempt';

import { completionPayload } from '../queries/attempt.mapper';

/** O simulado só vai ao servidor aqui; sem conexão, espera no outbox. */
export function completeMockExam(userId: string, attempt: MockAttempt, finishedAt: Date) {
  return enqueueCommand({
    userId,
    route: 'complete-mock-exam',
    resourceId: attempt.mockExamId,
    command: newCommand(completionPayload(attempt, finishedAt)),
  });
}
