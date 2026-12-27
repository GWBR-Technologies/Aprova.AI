import { and, eq, inArray } from 'drizzle-orm';

import type { PushTokenRepository } from '../../application/ports/push-token.port.ts';
import type { Executor } from './database.ts';
import { pushTokens } from './schema.ts';

export function pushTokenRepository(db: Executor): PushTokenRepository {
  return {
    async register(userId, token, at) {
      await db
        .insert(pushTokens)
        .values({ token, userId, createdAt: at, updatedAt: at })
        .onConflictDoUpdate({ target: pushTokens.token, set: { userId, updatedAt: at } });
    },

    async listByUser(userId) {
      const rows = await db.select({ token: pushTokens.token }).from(pushTokens).where(eq(pushTokens.userId, userId));
      return rows.map((r) => r.token);
    },

    async remove(userId, tokens) {
      if (tokens.length === 0) return;
      await db.delete(pushTokens).where(and(eq(pushTokens.userId, userId), inArray(pushTokens.token, tokens)));
    },

    async removeAllOf(userId) {
      await db.delete(pushTokens).where(eq(pushTokens.userId, userId));
    },
  };
}
