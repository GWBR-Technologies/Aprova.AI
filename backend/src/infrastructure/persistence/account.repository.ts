import { and, eq, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';

import type { AccountDeletionRepository, AccountRepository } from '../../application/ports/account.port.ts';
import { sha256 } from './canonical-json.ts';
import type { Executor } from './database.ts';
import { accountDeletions, essayView, mockExamView, performanceSummary, users } from './schema.ts';
import { questionProgress } from './schema-content.ts';
import { focusDaily, studyDaily, studyProfileView, studyScheduleView } from './schema-study.ts';

/** O mesmo valor de sha256(userId), calculado no banco. */
export const accountHashOf = (id: PgColumn) => sql`sha256(convert_to(${id}::text, 'UTF8'))`;

export function accountRepository(db: Executor): AccountRepository {
  const eraseReadModels = async (userId: string) => {
    for (const view of [essayView, mockExamView, performanceSummary, studyProfileView, studyScheduleView, focusDaily, studyDaily, questionProgress]) {
      await db.delete(view).where(eq(view.userId, userId));
    }
  };

  return {
    async isActive(userId) {
      const [user] = await db.select({ status: users.status }).from(users).where(eq(users.id, userId)).for('share');
      return user?.status === 'active';
    },

    async startDeletion(userId) {
      const [user] = await db
        .update(users)
        .set({ status: 'deleting' })
        .where(and(eq(users.id, userId), eq(users.status, 'active')))
        .returning({ provider: users.provider });
      return user?.provider ?? null;
    },

    async erase(userId) {
      await eraseReadModels(userId);
      // O papel dos Workers não apaga em write: só executa esta função, criada na migração 0006.
      await db.execute(sql`SELECT "write"."erase_account"(${userId}::uuid)`);
    },

    eraseReadModels,
  };
}

export function accountDeletionRepository(db: Executor): AccountDeletionRepository {
  const ofAccount = (userId: string) => eq(accountDeletions.accountHash, sha256(userId));

  return {
    async open({ userId, requestedAt, revocation }) {
      await db
        .insert(accountDeletions)
        .values({ accountHash: sha256(userId), requestedAt, revocation })
        .onConflictDoUpdate({ target: accountDeletions.accountHash, set: { completedAt: null } });
    },

    async find(userId) {
      const [row] = await db.select().from(accountDeletions).where(ofAccount(userId));
      return row ? { ...row, accountHash: row.accountHash.toString('hex') } : null;
    },

    async setRevocation(userId, revocation) {
      await db.update(accountDeletions).set({ revocation }).where(ofAccount(userId));
    },

    async complete(userId, at) {
      await db.update(accountDeletions).set({ completedAt: at }).where(ofAccount(userId));
    },

    async list() {
      const { accountHash, requestedAt, completedAt } = accountDeletions;
      const rows = await db.select({ accountHash, requestedAt, completedAt }).from(accountDeletions).orderBy(requestedAt);
      return rows.map((row) => ({ ...row, accountHash: row.accountHash.toString('hex') }));
    },

    async addMissing(records) {
      for (const { accountHash, requestedAt, completedAt } of records) {
        await db
          .insert(accountDeletions)
          .values({ accountHash: Buffer.from(accountHash, 'hex'), requestedAt, completedAt })
          .onConflictDoNothing();
      }
    },

    async survivors() {
      const rows = await db
        .select({ id: users.id })
        .from(users)
        .innerJoin(accountDeletions, eq(accountDeletions.accountHash, accountHashOf(users.id)));
      return rows.map((row) => row.id);
    },
  };
}
