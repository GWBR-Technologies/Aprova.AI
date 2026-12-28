import { beginAccountDeletion } from '../account/begin-account-deletion.ts';
import { Unauthenticated } from '../errors.ts';
import type { UnitOfWork } from '../ports/unit-of-work.port.ts';
import type { CommandResult } from './accept-command.ts';

import type { CommandEnvelope } from '@contracts/commands/command-envelope.ts';
import type { RequestAccountDeletionPayload } from '@contracts/commands/request-account-deletion.command.ts';

type Deps = { uow: UnitOfWork; now: () => Date; newId: () => string };

/**
 * Não passa pelo acceptCommand: a chave de idempotência é a própria conta, que só é excluída uma vez,
 * e o command_log dela também é apagado. Um reenvio devolve o 202 mesmo depois de tudo concluído.
 */
export function makeRequestAccountDeletionHandler(deps: Deps) {
  return (userId: string, { commandId, payload }: CommandEnvelope<RequestAccountDeletionPayload>): Promise<CommandResult> =>
    deps.uow.run(async (tx) => {
      const now = deps.now();
      // Sessões antes da conta, na mesma ordem do refresh, para os dois não se bloquearem.
      await tx.refreshTokens.revokeAllOf(userId, now);
      const provider = await tx.accounts.startDeletion(userId);
      if (!provider) {
        const previous = await tx.accountDeletions.find(userId);
        if (!previous) throw new Unauthenticated();
        return { accepted: { commandId, status: 'accepted', receivedAt: previous.requestedAt.toISOString() }, replayed: true };
      }

      const code = payload.appleAuthorizationCode;
      await beginAccountDeletion(tx, {
        userId,
        requestedAt: now,
        revocation: provider === 'apple' && code ? { authorizationCode: code } : null,
        correlationId: commandId,
        eventId: deps.newId(),
      });
      return { accepted: { commandId, status: 'accepted', receivedAt: now.toISOString() }, replayed: false };
    });
}
