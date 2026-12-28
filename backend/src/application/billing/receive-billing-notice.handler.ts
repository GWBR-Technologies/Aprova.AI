import type { UnitOfWork } from '../ports/unit-of-work.port.ts';
import { subscriptionSyncRequested } from './subscription-sync.ts';

const CONSUMER = 'billing-notice';

type Deps = { uow: UnitOfWork; now: () => Date; newId: () => string };

/** Aviso do provedor: só diz quais contas reler. `noticeId` é o mesmo em toda reentrega. */
export type BillingNotice = { noticeId: string; userIds: string[] };

/**
 * Registra o aviso e pede a leitura de cada conta, na mesma transação. O conteúdo do aviso não muda
 * plano nenhum. Uma conta que não existe aqui, ou em exclusão, é ignorada.
 */
export function makeReceiveBillingNoticeHandler({ uow, now, newId }: Deps) {
  return ({ noticeId, userIds }: BillingNotice): Promise<void> =>
    uow.run(async (tx) => {
      if (!(await tx.processedEvents.claim(CONSUMER, noticeId))) return;
      for (const userId of new Set(userIds)) {
        if (!(await tx.accounts.isActive(userId))) continue;
        await tx.outbox.add(subscriptionSyncRequested({ userId, eventId: newId(), correlationId: noticeId, causationId: noticeId, at: now() }));
      }
    });
}
