import type { UnitOfWork } from '../ports/unit-of-work.port.ts';
import { subscriptionSyncRequested } from './subscription-sync.ts';

const HOUR_MS = 60 * 60_000;
const BATCH_SIZE = 500;

// Valores iniciais. A leitura de quem está em carência vale 24 horas: o intervalo dá quatro chances de
// renová-la antes de o plano cair.
const ENDING_WITHIN_MS = HOUR_MS;
const ACTIVE_CHECK_EVERY_MS = HOUR_MS;
const STALLED_CHECK_EVERY_MS = 6 * HOUR_MS;

type Deps = { uow: UnitOfWork; now: () => Date; newId: () => string };

/**
 * Relê no provedor as assinaturas cujo aviso pode ter se perdido: a ativa que está para vencer ou já
 * passou do fim, e as que esperam pagamento. A vencida e a reembolsada só voltam com uma compra nova.
 */
export async function reconcileSubscriptions({ uow, now, newId }: Deps): Promise<number> {
  const at = now();
  const from = (ms: number) => new Date(at.getTime() + ms);
  return uow.run(async (tx) => {
    const ending = await tx.subscriptions.findUnchecked(
      { statuses: ['active'], endingBefore: from(ENDING_WITHIN_MS), since: from(-ACTIVE_CHECK_EVERY_MS) },
      BATCH_SIZE,
    );
    const stalled = await tx.subscriptions.findUnchecked(
      { statuses: ['grace', 'on_hold', 'pending', 'paused'], since: from(-STALLED_CHECK_EVERY_MS) },
      BATCH_SIZE,
    );
    for (const userId of [...ending, ...stalled]) {
      const id = newId();
      await tx.outbox.add(subscriptionSyncRequested({ userId, eventId: id, correlationId: id, causationId: id, at }));
    }
    return ending.length + stalled.length;
  });
}
