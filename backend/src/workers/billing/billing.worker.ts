import type { makeSyncSubscriptionHandler } from '../../application/billing/sync-subscription.handler.ts';
import type { Logger } from '../../application/ports/logger.port.ts';
import { SUBSCRIPTION_SYNC_CONSUMER } from '../../application/ports/processed-events.port.ts';
import { type MessageHandler, PermanentFailure } from '../../application/ports/queue.port.ts';
import type { UnitOfWork } from '../../application/ports/unit-of-work.port.ts';

type Deps = {
  uow: UnitOfWork;
  sync: ReturnType<typeof makeSyncSubscriptionHandler>;
  logger: Logger;
  now: () => Date;
  newId: () => string;
};

/**
 * Atende o pedido de leitura da assinatura. O registro em processed_events vem depois do efeito:
 * repetir a leitura é seguro, e o pedido sem registro volta à fila pelo reconciliador do relay.
 */
export function makeBillingProcessor({ uow, sync, logger, now, newId }: Deps): MessageHandler {
  return async ({ message, jobId, attemptsMade, maxAttempts }) => {
    if (message.type !== 'SubscriptionSyncRequested') throw new PermanentFailure(`Evento inesperado: ${message.type}`);
    const { eventId, correlationId, aggregateId, aggregateVersion } = message;
    if (await uow.run((tx) => tx.processedEvents.has(SUBSCRIPTION_SYNC_CONSUMER, eventId))) return;
    try {
      const outcome = await sync(message.payload.userId);
      // A compra de outra conta precisa de atendimento: o aluno pagou e entrou com outro login.
      if (outcome === 'other_account') logger.warn({ correlationId, outcome }, 'Assinatura pertence a outra conta');
      else logger.info({ correlationId, outcome }, 'Assinatura lida no provedor');
      await uow.run((tx) => tx.processedEvents.claim(SUBSCRIPTION_SYNC_CONSUMER, eventId));
    } catch (err) {
      const attempts = attemptsMade + 1;
      if (attempts >= maxAttempts) {
        await uow.run(async (tx) => {
          // Só a primeira falha final gera alerta: o reconciliador do relay continua republicando o pedido.
          if (!(await tx.processedEvents.claim(`${SUBSCRIPTION_SYNC_CONSUMER}:dead-letter`, eventId))) return;
          await tx.outbox.add({
            eventId: newId(),
            type: 'MessageDeadLettered',
            version: 1,
            occurredAt: now().toISOString(),
            aggregateId,
            aggregateVersion,
            correlationId,
            causationId: eventId,
            payload: { queue: 'billing', jobId, attempts, error: err instanceof Error ? err.message : 'erro desconhecido', original: message },
          });
        });
      }
      throw err;
    }
  };
}
