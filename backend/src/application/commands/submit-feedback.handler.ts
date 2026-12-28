import { FeedbackLimitReached, InvalidCommand } from '../errors.ts';
import type { UnitOfWork } from '../ports/unit-of-work.port.ts';
import { acceptCommand } from './accept-command.ts';

import type { CommandEnvelope } from '@contracts/commands/command-envelope.ts';
import type { SubmitFeedbackPayload } from '@contracts/commands/submit-feedback.command.ts';

const DAY_MS = 24 * 60 * 60_000;
export const FEEDBACK_DAILY_LIMIT = 20;

type Deps = { uow: UnitOfWork; now: () => Date };

/**
 * Guarda o relato para a equipe. Não publica evento: nada é derivado dele. A questão não é conferida
 * no acervo, porque ela pode ter sido retirada enquanto o relato esperava a conexão.
 */
export function makeSubmitFeedbackHandler(deps: Deps) {
  return (userId: string, cmd: CommandEnvelope<SubmitFeedbackPayload>) =>
    deps.uow.run((tx) => {
      const now = deps.now();
      return acceptCommand(tx, userId, cmd, 'SubmitFeedback', now, async () => {
        const recent = await tx.feedback.countSince(userId, new Date(now.getTime() - DAY_MS));
        if (recent >= FEEDBACK_DAILY_LIMIT) throw new FeedbackLimitReached({ dailyLimit: FEEDBACK_DAILY_LIMIT });
        const stored = await tx.feedback.insert({ ...cmd.payload, id: cmd.commandId, userId, createdAt: new Date(cmd.issuedAt), receivedAt: now });
        if (!stored) throw new InvalidCommand('Identificador de relato já usado');
      });
    });
}
