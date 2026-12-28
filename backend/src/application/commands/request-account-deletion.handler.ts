import { beginAccountDeletion } from '../account/begin-account-deletion.ts';
import { Unauthenticated } from '../errors.ts';
import { type AccessRevocationPort, AccessRevocationRejected } from '../ports/access-revocation.port.ts';
import type { PendingRevocation } from '../ports/account.port.ts';
import type { Logger } from '../ports/logger.port.ts';
import type { UnitOfWork } from '../ports/unit-of-work.port.ts';
import type { CommandResult } from './accept-command.ts';

import type { CommandEnvelope } from '@contracts/commands/command-envelope.ts';
import type { RequestAccountDeletionPayload } from '@contracts/commands/request-account-deletion.command.ts';

type Deps = {
  uow: UnitOfWork;
  now: () => Date;
  newId: () => string;
  logger: Logger;
  /** null sem a chave da Apple: o código segue para o Worker, que o descarta ou o usa. */
  revocation: Pick<AccessRevocationPort, 'exchange'> | null;
};

/**
 * Não passa pelo acceptCommand: a chave de idempotência é a própria conta, que só é excluída uma vez,
 * e o command_log dela também é apagado. Um reenvio devolve o 202 mesmo depois de tudo concluído.
 */
export function makeRequestAccountDeletionHandler(deps: Deps) {
  /**
   * Troca o código já no pedido: ele vence em poucos minutos, e a fila pode atrasar. Fica fora da
   * transação, por ser uma chamada de rede. A falha não impede a exclusão: o Worker tenta de novo.
   */
  async function pendingRevocation(userId: string, code: string, correlationId: string): Promise<PendingRevocation | null> {
    // No reenvio, a exclusão já começou e o código já foi usado.
    if (!deps.revocation || !(await deps.uow.run((tx) => tx.accounts.isActive(userId)))) return { authorizationCode: code };
    try {
      return { token: await deps.revocation.exchange(code) };
    } catch (err) {
      const rejected = err instanceof AccessRevocationRejected;
      deps.logger.warn({ correlationId, rejected, reason: err instanceof Error ? err.message : 'erro desconhecido' }, 'Código da Apple não trocado no pedido de exclusão');
      return rejected ? null : { authorizationCode: code };
    }
  }

  return async (userId: string, { commandId, payload }: CommandEnvelope<RequestAccountDeletionPayload>): Promise<CommandResult> => {
    const code = payload.appleAuthorizationCode;
    const revocation = code ? await pendingRevocation(userId, code, commandId) : null;

    return deps.uow.run(async (tx) => {
      const now = deps.now();
      // Sessões antes da conta, na mesma ordem do refresh, para os dois não se bloquearem.
      await tx.refreshTokens.revokeAllOf(userId, now);
      const provider = await tx.accounts.startDeletion(userId);
      if (!provider) {
        const previous = await tx.accountDeletions.find(userId);
        if (!previous) throw new Unauthenticated();
        // Dois envios ao mesmo tempo: só um troca o código, e pode ser o que chegou depois à exclusão.
        if (revocation && 'token' in revocation) await tx.accountDeletions.setRevocation(userId, revocation);
        return { accepted: { commandId, status: 'accepted', receivedAt: previous.requestedAt.toISOString() }, replayed: true };
      }

      await beginAccountDeletion(tx, {
        userId,
        requestedAt: now,
        revocation: provider === 'apple' ? revocation : null,
        correlationId: commandId,
        eventId: deps.newId(),
      });
      return { accepted: { commandId, status: 'accepted', receivedAt: now.toISOString() }, replayed: false };
    });
  };
}
