import { and, eq, lt } from 'drizzle-orm';

import type { SubscriptionRepository } from '../../application/ports/subscription.port.ts';
import type { Executor } from './database.ts';
import { subscriptions } from './schema.ts';

const { store, purchaseId, period, status, periodEndsAt, graceEndsAt, willRenew, readAt } = subscriptions;
const columns = { store, purchaseId, period, status, periodEndsAt, graceEndsAt, willRenew, readAt };

export function subscriptionRepository(db: Executor): SubscriptionRepository {
  return {
    async find(userId) {
      const [row] = await db.select(columns).from(subscriptions).where(eq(subscriptions.userId, userId));
      return row ?? null;
    },

    async ownerOf(store, purchaseId) {
      const [row] = await db
        .select({ userId: subscriptions.userId })
        .from(subscriptions)
        .where(and(eq(subscriptions.store, store), eq(subscriptions.purchaseId, purchaseId)));
      return row?.userId ?? null;
    },

    async saveIfNewer(userId, subscription) {
      const rows = await db
        .insert(subscriptions)
        .values({ userId, ...subscription })
        .onConflictDoUpdate({ target: subscriptions.userId, set: subscription, setWhere: lt(subscriptions.readAt, subscription.readAt) })
        .returning({ userId: subscriptions.userId });
      return rows.length > 0;
    },
  };
}
