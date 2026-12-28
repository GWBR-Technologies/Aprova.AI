import { and, asc, eq, inArray, isNotNull, isNull, lt, notExists, or, sql } from 'drizzle-orm';

import type { OutboxRepository } from '../../application/ports/outbox.port.ts';
import { SUBSCRIPTION_SYNC_CONSUMER } from '../../application/ports/processed-events.port.ts';
import { accountHashOf } from './account.repository.ts';
import type { Executor } from './database.ts';
import { accountDeletions, essays, mockExams, outbox, processedEvents } from './schema.ts';

/** Situação do outbox para as métricas do relay. */
export async function outboxPendingStats(db: Executor, now: Date) {
  const [row] = await db
    .select({ pending: sql<number>`count(*)::int`, oldest: sql<string | null>`min(${outbox.createdAt})` })
    .from(outbox)
    .where(isNull(outbox.publishedAt));
  const oldest = row?.oldest ? new Date(row.oldest).getTime() : now.getTime();
  return { pending: row?.pending ?? 0, oldestAgeSeconds: Math.max((now.getTime() - oldest) / 1000, 0) };
}

export function outboxRepository(db: Executor): OutboxRepository {
  return {
    async add(message) {
      await db.insert(outbox).values({
        eventId: message.eventId,
        eventType: message.type,
        aggregateId: message.aggregateId,
        correlationId: message.correlationId,
        envelope: message,
      });
    },

    async claimPending(limit) {
      const rows = await db
        .select({ id: outbox.id, envelope: outbox.envelope })
        .from(outbox)
        .where(isNull(outbox.publishedAt))
        .orderBy(asc(outbox.id))
        .limit(limit)
        .for('update', { skipLocked: true });
      return rows.map((r) => ({ id: r.id, message: r.envelope }));
    },

    async markPublished(ids, at) {
      if (ids.length === 0) return;
      await db.update(outbox).set({ publishedAt: at }).where(inArray(outbox.id, ids));
    },

    async recordFailure(ids, error) {
      if (ids.length === 0) return;
      await db
        .update(outbox)
        .set({ attempts: sql`${outbox.attempts} + 1`, lastError: error })
        .where(inArray(outbox.id, ids));
    },

    async requeueStalled(publishedBefore) {
      // Um job perdido com o Redis deixa o agregado em 'processing' para sempre; republicar é
      // seguro porque o jobId é determinístico e os consumidores são idempotentes (§8.4 do guia).
      const essayRows = await db
        .update(outbox)
        .set({ publishedAt: null })
        .from(essays)
        .where(
          and(
            eq(outbox.eventType, 'EssaySubmitted'),
            eq(outbox.aggregateId, essays.id),
            eq(essays.status, 'processing'),
            lt(outbox.publishedAt, publishedBefore),
          ),
        )
        .returning({ id: outbox.id });
      const mockExamRows = await db
        .update(outbox)
        .set({ publishedAt: null })
        .from(mockExams)
        .where(
          and(
            eq(outbox.eventType, 'MockExamCompleted'),
            eq(outbox.aggregateId, mockExams.id),
            eq(mockExams.status, 'processing'),
            lt(outbox.publishedAt, publishedBefore),
          ),
        )
        .returning({ id: outbox.id });
      const deletionRows = await db
        .update(outbox)
        .set({ publishedAt: null })
        .from(accountDeletions)
        .where(
          and(
            eq(outbox.eventType, 'AccountDeletionRequested'),
            eq(accountDeletions.accountHash, accountHashOf(outbox.aggregateId)),
            or(isNull(accountDeletions.completedAt), isNotNull(accountDeletions.revocation)),
            lt(outbox.publishedAt, publishedBefore),
          ),
        )
        .returning({ id: outbox.id });
      const answered = db
        .select({ eventId: processedEvents.eventId })
        .from(processedEvents)
        .where(and(eq(processedEvents.consumer, SUBSCRIPTION_SYNC_CONSUMER), eq(processedEvents.eventId, outbox.eventId)));
      const syncRows = await db
        .update(outbox)
        .set({ publishedAt: null })
        .where(and(eq(outbox.eventType, 'SubscriptionSyncRequested'), lt(outbox.publishedAt, publishedBefore), notExists(answered)))
        .returning({ id: outbox.id });
      return essayRows.length + mockExamRows.length + deletionRows.length + syncRows.length;
    },

    async deletePublishedBefore(before) {
      const rows = await db.delete(outbox).where(lt(outbox.publishedAt, before)).returning({ id: outbox.id });
      return rows.length;
    },
  };
}
