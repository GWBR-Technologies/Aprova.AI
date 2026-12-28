import { InvalidCommand } from '../errors.ts';
import type { UnitOfWork } from '../ports/unit-of-work.port.ts';
import { acceptCommand } from './accept-command.ts';

import type { AnswerQuestionPayload } from '@contracts/commands/answer-question.command.ts';
import type { CommandEnvelope } from '@contracts/commands/command-envelope.ts';

type Deps = { uow: UnitOfWork; now: () => Date; newId: () => string };

export function makeAnswerQuestionHandler(deps: Deps) {
  return (userId: string, cmd: CommandEnvelope<AnswerQuestionPayload>) =>
    deps.uow.run((tx) => {
      const now = deps.now();
      return acceptCommand(tx, userId, cmd, 'AnswerQuestion', now, async () => {
        const { questionId, selectedOption, answerKeyVersion } = cmd.payload;
        const options = await tx.examPapers.answerableOptions(questionId, answerKeyVersion);
        if (!options?.includes(selectedOption)) throw new InvalidCommand('questão, alternativa ou versão do gabarito inexistente');
        // Um comando registra uma resposta, então o commandId serve de identificador dela.
        // answeredAt vem do issuedAt: o aluno pode ter respondido offline, antes do envio. Com o relógio do
        // aparelho adiantado, vale a hora do recebimento.
        await tx.questionAnswers.insert({
          id: cmd.commandId,
          userId,
          questionId,
          selectedOption,
          answerKeyVersion,
          answeredAt: new Date(Math.min(Date.parse(cmd.issuedAt), now.getTime())),
        });
        await tx.outbox.add({
          eventId: deps.newId(),
          type: 'QuestionAnswered',
          version: 1,
          occurredAt: now.toISOString(),
          aggregateId: cmd.commandId,
          aggregateVersion: 1,
          correlationId: cmd.commandId,
          causationId: cmd.commandId,
          payload: { answerId: cmd.commandId, userId },
        });
      });
    });
}
