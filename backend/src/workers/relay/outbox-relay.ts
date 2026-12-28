import { reconcileSubscriptions } from '../../application/billing/reconcile-subscriptions.ts';
import type { OutboxMessage } from '../../application/messages.ts';
import type { Logger } from '../../application/ports/logger.port.ts';
import type { QueuePort } from '../../application/ports/queue.port.ts';
import type { UnitOfWork } from '../../application/ports/unit-of-work.port.ts';
import { purgeExpired } from './retention.ts';
import { ROUTES } from './routes.ts';

/**
 * jobId determinístico, para o BullMQ ignorar uma publicação repetida. Na dead-letter ele usa o
 * eventId: a mesma redação pode falhar na correção e depois no aviso, e a segunda cópia seria
 * descartada como repetida.
 */
const jobIdOf = (message: OutboxMessage) =>
  `${message.type}_${message.aggregateId}_${message.type === 'MessageDeadLettered' ? message.eventId : message.correlationId}`;

type RelayDeps = { uow: UnitOfWork; queue: QueuePort; now: () => Date };

const BATCH_SIZE = 100;

/**
 * Publica um lote do outbox e o marca como publicado na mesma transação (§8.2 do guia). Se a
 * publicação falhar, a transação reverte e o lote volta a ser tentado; o que já tinha sido
 * publicado é absorvido pelo jobId determinístico e pela idempotência dos consumidores.
 */
export async function relayOnce(deps: RelayDeps): Promise<number> {
  let claimedIds: number[] = [];
  try {
    return await deps.uow.run(async (tx) => {
      const rows = await tx.outbox.claimPending(BATCH_SIZE);
      claimedIds = rows.map((r) => r.id);
      for (const { message } of rows) {
        for (const queue of ROUTES[message.type]) {
          await deps.queue.publish(queue, message, { jobId: jobIdOf(message) });
        }
      }
      await tx.outbox.markPublished(claimedIds, deps.now());
      return rows.length;
    });
  } catch (err) {
    const error = err instanceof Error ? err.message : 'erro desconhecido';
    await deps.uow.run((tx) => tx.outbox.recordFailure(claimedIds, error)).catch(() => undefined);
    throw err;
  }
}

// Valores iniciais a calibrar no teste de carga (§8.3 do guia).
const BUSY_INTERVAL_MS = 500;
const IDLE_INTERVAL_MS = 2_000;
const MAX_BACKOFF_MS = 30_000;
const RECONCILE_EVERY_MS = 5 * 60_000;
const STALLED_AFTER_MS = 15 * 60_000;
const CLEANUP_EVERY_MS = 60 * 60_000;

/** Laço do processo relay: publica o outbox, reconcilia jobs perdidos e limpa linhas antigas. */
export function startRelay(deps: RelayDeps & { logger: Logger; newId: () => string }) {
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  let failures = 0;
  let lastReconcile = 0;
  let lastCleanup = 0;
  let running: Promise<void> = Promise.resolve();

  /** A falha de um cuidado periódico fica nele: não pode atrasar a publicação nem os outros. */
  const attempt = async (name: string, work: () => Promise<void>) => {
    try {
      await work();
    } catch (err) {
      deps.logger.error({ err, task: name }, 'Falha num cuidado periódico do relay');
    }
  };

  const upkeep = async () => {
    const nowMs = deps.now().getTime();
    if (nowMs - lastReconcile >= RECONCILE_EVERY_MS) {
      lastReconcile = nowMs;
      await attempt('reconcile-outbox', async () => {
        const requeued = await deps.uow.run((tx) => tx.outbox.requeueStalled(new Date(nowMs - STALLED_AFTER_MS)));
        if (requeued > 0) deps.logger.warn({ requeued }, 'Eventos republicados pelo reconciliador');
      });
      await attempt('reconcile-subscriptions', async () => {
        const rechecks = await reconcileSubscriptions(deps);
        if (rechecks > 0) deps.logger.info({ rechecks }, 'Assinaturas a reler no provedor');
      });
    }
    if (nowMs - lastCleanup >= CLEANUP_EVERY_MS) {
      lastCleanup = nowMs;
      await attempt('cleanup', async () => {
        const removed = await purgeExpired(deps);
        deps.logger.info({ removed }, 'Limpeza periódica concluída');
      });
    }
  };

  const tick = async () => {
    let delay = IDLE_INTERVAL_MS;
    try {
      await upkeep();
      const published = await relayOnce(deps);
      failures = 0;
      if (published > 0) delay = BUSY_INTERVAL_MS;
    } catch (err) {
      failures += 1;
      delay = Math.min(IDLE_INTERVAL_MS * 2 ** failures, MAX_BACKOFF_MS);
      deps.logger.error({ err, failures }, 'Falha ao publicar o outbox');
    }
    if (!stopped) timer = setTimeout(() => (running = tick()), delay);
  };

  running = tick();

  return {
    async stop() {
      stopped = true;
      clearTimeout(timer);
      await running;
    },
  };
}
