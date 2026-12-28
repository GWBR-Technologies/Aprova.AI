import type { AnswerQuestionPayload } from '@contracts/commands/answer-question.command';

import { newCommand } from '@/core/outbox/commands';
import { enqueueCommand } from '@/core/outbox/instance';
import { recordLocalAnswer } from '@/core/study/progress';

/**
 * A tela já mostrou certo ou errado com o gabarito do aparelho; o registro segue pelo outbox. A cópia
 * local vale para a revisão e para o treino enquanto o servidor não a conhece.
 */
export async function answerQuestion(userId: string, payload: AnswerQuestionPayload) {
  const command = newCommand(payload);
  const { questionId, selectedOption } = payload;
  // Sem a cópia local, a resposta ainda chega ao servidor.
  await recordLocalAnswer(userId, questionId, { selectedOption, answeredAt: command.issuedAt }).catch(() => undefined);
  await enqueueCommand({ userId, route: 'answer-question', command });
}
