import type { AnswerQuestionPayload } from '@contracts/commands/answer-question.command';

import { newCommand } from '@/core/outbox/commands';
import { enqueueCommand } from '@/core/outbox/instance';

/** A tela já mostrou certo ou errado com o gabarito recebido; o registro segue pelo outbox. */
export function answerQuestion(userId: string, payload: AnswerQuestionPayload) {
  return enqueueCommand({ userId, route: 'answer-question', command: newCommand(payload) });
}
