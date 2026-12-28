import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { makeSyncSubscriptionHandler } from '../../src/application/billing/sync-subscription.handler.ts';
import type { StoredSubscription } from '../../src/application/ports/subscription.port.ts';
import { createDatabase, type Database } from '../../src/infrastructure/persistence/database.ts';
import { entitlementRepository } from '../../src/infrastructure/persistence/entitlement.repository.ts';
import { subscriptionRepository } from '../../src/infrastructure/persistence/subscription.repository.ts';
import { drizzleUnitOfWork } from '../../src/infrastructure/persistence/unit-of-work.ts';
import { fakeSubscriptionProvider } from '../support/subscription-provider.ts';

// Recria os esquemas do banco de TEST_DATABASE_URL: use só uma instância descartável.
const dbUrl = process.env.TEST_DATABASE_URL;
const now = new Date('2027-01-10T12:00:00Z');
const subscription = (change: Partial<StoredSubscription> = {}): StoredSubscription => ({
  store: 'APP_STORE',
  purchaseId: randomUUID(),
  period: 'MONTHLY',
  status: 'active',
  periodEndsAt: new Date('2027-01-31T12:00:00Z'),
  graceEndsAt: null,
  willRenew: true,
  readAt: now,
  ...change,
});

describe.skipIf(!dbUrl)('assinatura com PostgreSQL', () => {
  let db: Database;
  const newUser = () => drizzleUnitOfWork(db).run((tx) => tx.users.findOrCreate('google', randomUUID()));

  beforeAll(async () => {
    db = createDatabase(dbUrl ?? '', 5);
    await db.execute(sql`DROP SCHEMA IF EXISTS "write" CASCADE`);
    await db.execute(sql`DROP SCHEMA IF EXISTS "read" CASCADE`);
    await db.execute(sql`DROP SCHEMA IF EXISTS "drizzle" CASCADE`);
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)) });
  });

  afterAll(async () => {
    await db?.$client.end();
  });

  it('guarda a leitura mais nova e ignora a mais antiga ou repetida', async () => {
    const userId = await newUser();
    const repository = subscriptionRepository(db);
    const first = subscription();

    await expect(repository.saveIfNewer(userId, first)).resolves.toBe(true);
    await expect(repository.saveIfNewer(userId, { ...first, status: 'expired' })).resolves.toBe(false);
    await expect(repository.find(userId)).resolves.toEqual(first);

    const newer = { ...first, status: 'grace' as const, graceEndsAt: new Date('2027-02-16T12:00:00Z'), readAt: new Date(now.getTime() + 1) };
    await expect(repository.saveIfNewer(userId, newer)).resolves.toBe(true);
    await expect(repository.find(userId)).resolves.toEqual(newer);
  });

  it('duas contas que restauram a mesma compra ao mesmo tempo: só uma fica com ela', async () => {
    const users = [await newUser(), await newUser()];
    const { readAt, ...bought } = subscription();
    const provider = fakeSubscriptionProvider(() => now);
    for (const userId of users) provider.readings.set(userId, { readAt, subscription: bought, testPurchase: false });
    const sync = makeSyncSubscriptionHandler({ uow: drizzleUnitOfWork(db), provider, now: () => now, acceptsTestPurchases: () => false });

    await Promise.allSettled(users.map((userId) => sync(userId)));
    const plans = await Promise.all(users.map((userId) => entitlementRepository(db).get(userId, now)));
    expect(plans.toSorted()).toEqual(['FREE', 'PREMIUM']);
  });
});
