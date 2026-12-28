import { randomUUID } from 'node:crypto';

import pino from 'pino';
import { describe, expect, it } from 'vitest';

import { reconcileSubscriptions } from '../../src/application/billing/reconcile-subscriptions.ts';
import { makeSyncSubscriptionHandler } from '../../src/application/billing/sync-subscription.handler.ts';
import { subscriptionSyncRequested } from '../../src/application/billing/subscription-sync.ts';
import { PermanentFailure } from '../../src/application/ports/queue.port.ts';
import type { StoredSubscription } from '../../src/application/ports/subscription.port.ts';
import type { SubscriptionStatus } from '../../src/domain/billing/subscription.ts';
import { makeBillingProcessor } from '../../src/workers/billing/billing.worker.ts';
import { deliveryOf } from '../support/account-deletion.ts';
import { memoryStore } from '../support/memory-store.ts';
import { fakeSubscriptionProvider } from '../support/subscription-provider.ts';

const NOW = new Date('2027-01-10T12:00:00Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const after = (ms: number) => new Date(NOW.getTime() + ms);

const stored = (change: Partial<StoredSubscription> = {}): StoredSubscription => ({
  store: 'APP_STORE',
  purchaseId: randomUUID(),
  period: 'MONTHLY',
  status: 'active',
  periodEndsAt: after(20 * 24 * HOUR),
  graceEndsAt: null,
  willRenew: true,
  readAt: after(-7 * HOUR),
  ...change,
});

function setup() {
  let now = NOW;
  const store = memoryStore(() => now);
  const provider = fakeSubscriptionProvider(() => now);
  const deps = { uow: store.uow, now: () => now, newId: randomUUID };
  const sync = makeSyncSubscriptionHandler({ ...deps, provider, acceptsTestPurchases: () => false });
  return {
    store,
    provider,
    process: makeBillingProcessor({ ...deps, sync, logger: pino({ level: 'silent' }) }),
    reconcile: () => reconcileSubscriptions(deps),
    setNow: (at: Date) => (now = at),
  };
}

const request = (userId = 'user-1') => {
  const eventId = randomUUID();
  return subscriptionSyncRequested({ userId, eventId, correlationId: eventId, causationId: eventId, at: NOW });
};

describe('Worker billing', () => {
  it('lê a assinatura uma vez por pedido', async () => {
    const { store, provider, process } = setup();
    provider.readings.set('user-1', { readAt: NOW, subscription: stored(), testPurchase: false });
    const message = request();
    await process(deliveryOf(message));
    await expect(store.entitlements.get('user-1', NOW)).resolves.toBe('PREMIUM');

    provider.fail(true);
    await expect(process(deliveryOf(message))).resolves.toBeUndefined();
  });

  it('com o provedor fora do ar o plano não muda, e o pedido sem resposta volta à publicação', async () => {
    const { store, provider, process } = setup();
    provider.readings.set('user-1', { readAt: NOW, subscription: stored(), testPurchase: false });
    await process(deliveryOf(request()));

    provider.fail(true);
    const message = request();
    await store.uow.run(async (tx) => {
      await tx.outbox.add(message);
      await tx.outbox.markPublished([1], after(-16 * MINUTE));
    });
    await expect(process(deliveryOf(message))).rejects.toThrow('Provedor fora do ar');
    await expect(process(deliveryOf(message, 4))).rejects.toThrow('Provedor fora do ar');
    await expect(process(deliveryOf(message, 4))).rejects.toThrow('Provedor fora do ar');
    await expect(store.entitlements.get('user-1', NOW)).resolves.toBe('PREMIUM');
    const deadLetters = store.state.outbox.filter((r) => r.message.type === 'MessageDeadLettered');
    expect(deadLetters).toHaveLength(1);
    expect(deadLetters[0]?.message.payload).toMatchObject({ queue: 'billing', attempts: 5, original: message });

    const requeue = () => store.uow.run((tx) => tx.outbox.requeueStalled(after(-15 * MINUTE)));
    await expect(requeue()).resolves.toBe(1);
    provider.fail(false);
    await process(deliveryOf(message));
    await store.uow.run((tx) => tx.outbox.markPublished([1], after(-16 * MINUTE)));
    await expect(requeue()).resolves.toBe(0);
  });

  it('recusa outro evento sem tentar de novo', async () => {
    const { process } = setup();
    const message = { ...request(), type: 'AccountDeleted' as const };
    await expect(process(deliveryOf(message))).rejects.toBeInstanceOf(PermanentFailure);
  });
});

describe('conciliação das assinaturas', () => {
  const requested = (store: ReturnType<typeof memoryStore>) => store.state.outbox.map((r) => r.message.aggregateId);

  it('relê a ativa que está para vencer ou já passou do fim, e as que esperam pagamento', async () => {
    const { store, reconcile } = setup();
    const { subscriptions } = store.state;
    subscriptions.set('vence-em-breve', stored({ periodEndsAt: after(30 * MINUTE) }));
    subscriptions.set('passou-do-fim', stored({ periodEndsAt: after(-HOUR) }));
    for (const status of ['grace', 'on_hold', 'pending', 'paused'] satisfies SubscriptionStatus[]) subscriptions.set(status, stored({ status }));
    subscriptions.set('longe-do-fim', stored());
    subscriptions.set('lida-agora', stored({ periodEndsAt: after(30 * MINUTE), readAt: after(-59 * MINUTE) }));
    subscriptions.set('carência-lida-há-pouco', stored({ status: 'grace', readAt: after(-5 * HOUR) }));
    for (const status of ['expired', 'refunded'] satisfies SubscriptionStatus[]) subscriptions.set(status, stored({ status, periodEndsAt: after(-HOUR) }));

    await expect(reconcile()).resolves.toBe(6);
    expect(requested(store).sort()).toEqual(['grace', 'on_hold', 'passou-do-fim', 'paused', 'pending', 'vence-em-breve']);
  });

  it('não acumula pedidos enquanto o anterior não é atendido', async () => {
    const { store, reconcile, setNow } = setup();
    store.state.subscriptions.set('user-1', stored({ periodEndsAt: after(-HOUR) }));
    await reconcile();
    setNow(after(59 * MINUTE));
    await expect(reconcile()).resolves.toBe(0);
    setNow(after(61 * MINUTE));
    await expect(reconcile()).resolves.toBe(1);
  });

  it('quem está em carência não perde o Premium entre duas leituras, e perde quando ela termina', async () => {
    const { store, provider, process, reconcile, setNow } = setup();
    const ended = after(-HOUR);
    const readGrace = (at: Date) =>
      provider.readings.set('user-1', { readAt: at, testPurchase: false, subscription: stored({ status: 'grace', periodEndsAt: ended, graceEndsAt: new Date(at.getTime() + 24 * HOUR), purchaseId: 'compra' }) });
    readGrace(NOW);
    await process(deliveryOf(request()));

    for (let hour = 1; hour <= 72; hour += 1) {
      const at = after(hour * HOUR);
      setNow(at);
      readGrace(at);
      const before = store.state.outbox.length;
      await reconcile();
      for (const { message } of store.state.outbox.slice(before)) await process(deliveryOf(message));
      await expect(store.entitlements.get('user-1', at)).resolves.toBe('PREMIUM');
    }

    const at = after(80 * HOUR);
    setNow(at);
    provider.readings.set('user-1', { readAt: at, testPurchase: false, subscription: stored({ status: 'on_hold', periodEndsAt: ended, purchaseId: 'compra' }) });
    await reconcile();
    await process(deliveryOf(store.state.outbox.at(-1)!.message));
    await expect(store.entitlements.get('user-1', at)).resolves.toBe('FREE');
  });
});
