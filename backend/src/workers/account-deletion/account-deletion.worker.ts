import { type AccessRevocationPort, AccessRevocationRejected } from '../../application/ports/access-revocation.port.ts';
import type { PendingRevocation } from '../../application/ports/account.port.ts';
import type { EssayImagePort } from '../../application/ports/essay-image.port.ts';
import type { Logger } from '../../application/ports/logger.port.ts';
import { type MessageHandler, PermanentFailure } from '../../application/ports/queue.port.ts';
import type { SubscriptionProviderPort } from '../../application/ports/subscription.port.ts';
import type { UnitOfWork } from '../../application/ports/unit-of-work.port.ts';

import type { AccountDeletionRequested } from '@contracts/events/account.event.ts';

const CONSUMER = 'account-deletion';

type Deps = {
  uow: UnitOfWork;
  images: EssayImagePort;
  revocation: AccessRevocationPort;
  subscriptions: Pick<SubscriptionProviderPort, 'deleteSubscriber'>;
  logger: Logger;
  now: () => Date;
  newId: () => string;
};

/**
 * Revoga o acesso no provedor de login, apaga as fotos, o cliente no provedor de assinaturas e depois os
 * dados, numa única transação. Cada
 * passo pode ser repetido, e o registro da exclusão diz o que falta. Uma falha na revogação não segura
 * o apagamento: ele é feito, e só a revogação volta a ser tentada.
 */
export function makeAccountDeletionProcessor(deps: Deps): MessageHandler {
  async function revokeAccess(message: AccountDeletionRequested, pending: PendingRevocation) {
    const save = (next: PendingRevocation | null) => deps.uow.run((tx) => tx.accountDeletions.setRevocation(message.payload.userId, next));
    try {
      let token: string;
      if ('token' in pending) {
        token = pending.token;
      } else {
        // O código vale uma única vez: o token é guardado antes de ser usado.
        token = await deps.revocation.exchange(pending.authorizationCode);
        await save({ token });
      }
      await deps.revocation.revoke(token);
    } catch (err) {
      if (!(err instanceof AccessRevocationRejected)) throw err;
      deps.logger.warn({ correlationId: message.correlationId, reason: err.message }, 'Acesso não revogado no provedor de login');
    }
    await save(null);
  }

  async function erase(message: AccountDeletionRequested, accountHash: string) {
    const { userId } = message.payload;
    await deps.images.removeAllOf(userId);
    await deps.subscriptions.deleteSubscriber(userId);
    const now = deps.now();
    await deps.uow.run(async (tx) => {
      await tx.accounts.erase(userId);
      await tx.accountDeletions.complete(userId, now);
      await tx.outbox.add({
        eventId: deps.newId(),
        type: 'AccountDeleted',
        version: 1,
        occurredAt: now.toISOString(),
        aggregateId: userId,
        aggregateVersion: 2,
        correlationId: message.correlationId,
        causationId: message.eventId,
        payload: { userId },
      });
    });
    // O log guarda uma segunda cópia do registro mínimo, fora do banco.
    deps.logger.info({ correlationId: message.correlationId, accountHash }, 'Conta excluída');
  }

  async function process(message: AccountDeletionRequested) {
    const deletion = await deps.uow.run((tx) => tx.accountDeletions.find(message.payload.userId));
    if (!deletion) return;

    let revocationError: unknown = null;
    if (deletion.revocation) await revokeAccess(message, deletion.revocation).catch((err: unknown) => (revocationError = err));
    if (!deletion.completedAt) await erase(message, deletion.accountHash);
    if (revocationError) throw revocationError;
  }

  return async ({ message, jobId, attemptsMade, maxAttempts }) => {
    if (message.type !== 'AccountDeletionRequested') throw new PermanentFailure(`Evento inesperado: ${message.type}`);
    try {
      await process(message);
    } catch (err) {
      const attempts = attemptsMade + 1;
      if (attempts >= maxAttempts) {
        await deps.uow.run(async (tx) => {
          // Só a primeira falha final gera alerta: o reconciliador do relay continua republicando o pedido.
          if (!(await tx.processedEvents.claim(`${CONSUMER}:dead-letter`, message.eventId))) return;
          await tx.outbox.add({
            eventId: deps.newId(),
            type: 'MessageDeadLettered',
            version: 1,
            occurredAt: deps.now().toISOString(),
            aggregateId: message.aggregateId,
            aggregateVersion: message.aggregateVersion,
            correlationId: message.correlationId,
            causationId: message.eventId,
            payload: { queue: CONSUMER, jobId, attempts, error: err instanceof Error ? err.message : 'erro desconhecido', original: message },
          });
        });
      }
      throw err;
    }
  };
}
