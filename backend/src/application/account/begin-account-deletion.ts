import type { PendingRevocation } from '../ports/account.port.ts';
import type { Tx } from '../ports/unit-of-work.port.ts';

type Request = { userId: string; requestedAt: Date; revocation: PendingRevocation | null; correlationId: string; eventId: string };

/**
 * Registra a exclusão, tira os aparelhos da lista de avisos e publica o evento que dispara o
 * apagamento. Quem chama já revogou as sessões e pôs a conta em exclusão na mesma transação.
 */
export async function beginAccountDeletion(tx: Tx, { userId, requestedAt, revocation, correlationId, eventId }: Request): Promise<void> {
  await tx.accountDeletions.open({ userId, requestedAt, revocation });
  await tx.pushTokens.removeAllOf(userId);
  await tx.outbox.add({
    eventId,
    type: 'AccountDeletionRequested',
    version: 1,
    occurredAt: requestedAt.toISOString(),
    aggregateId: userId,
    aggregateVersion: 1,
    correlationId,
    causationId: correlationId,
    payload: { userId },
  });
}
