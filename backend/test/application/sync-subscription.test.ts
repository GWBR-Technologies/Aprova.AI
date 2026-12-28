import { describe, expect, it } from 'vitest';

import { makeSyncSubscriptionHandler } from '../../src/application/billing/sync-subscription.handler.ts';
import type { Subscription } from '../../src/domain/billing/subscription.ts';
import { memoryStore } from '../support/memory-store.ts';
import { fakeSubscriptionProvider } from '../support/subscription-provider.ts';

const now = new Date('2027-01-10T12:00:00Z');
const periodEndsAt = new Date('2027-01-31T12:00:00Z');
const minutesLater = (minutes: number) => new Date(now.getTime() + minutes * 60_000);

const purchase: Subscription = {
  store: 'PLAY_STORE', purchaseId: 'compra-1', period: 'MONTHLY', status: 'active', periodEndsAt, graceEndsAt: null, willRenew: true,
};

function setup({ acceptsTestPurchases = false } = {}) {
  const store = memoryStore(() => now);
  const provider = fakeSubscriptionProvider(() => now);
  const sync = makeSyncSubscriptionHandler({ uow: store.uow, provider, now: () => now, acceptsTestPurchases: () => acceptsTestPurchases });
  const reads = (userId: string, change: Partial<Subscription> | null, { readAt = now, testPurchase = false } = {}) =>
    provider.readings.set(userId, { readAt, subscription: change && { ...purchase, ...change }, testPurchase });
  return { store, provider, sync, reads, planAt: (at: Date, userId = 'user-1') => store.entitlements.get(userId, at) };
}

describe('sincronização da assinatura', () => {
  it('compra confirmada libera o Premium até o fim do período', async () => {
    const { sync, reads, planAt } = setup();
    reads('user-1', {});

    await expect(sync('user-1')).resolves.toBe('updated');
    await expect(planAt(now)).resolves.toBe('PREMIUM');
    await expect(planAt(periodEndsAt)).resolves.toBe('FREE');
  });

  it('reembolso tira o Premium na hora', async () => {
    const { sync, reads, planAt } = setup();
    reads('user-1', {});
    await sync('user-1');
    reads('user-1', { status: 'refunded', willRenew: false }, { readAt: minutesLater(1) });

    await expect(sync('user-1')).resolves.toBe('updated');
    await expect(planAt(now)).resolves.toBe('FREE');
  });

  it('uma leitura mais antiga que a registrada não muda nada', async () => {
    const { sync, reads, planAt } = setup();
    reads('user-1', {}, { readAt: minutesLater(5) });
    await sync('user-1');
    reads('user-1', { status: 'expired' }, { readAt: minutesLater(4) });

    await expect(sync('user-1')).resolves.toBe('stale_reading');
    await expect(planAt(now)).resolves.toBe('PREMIUM');
  });

  it('com o provedor fora do ar, o plano segue até a validade', async () => {
    const { sync, reads, provider, planAt } = setup();
    reads('user-1', {});
    await sync('user-1');
    provider.fail(true);

    await expect(sync('user-1')).rejects.toThrow('Provedor fora do ar');
    await expect(planAt(now)).resolves.toBe('PREMIUM');
  });

  it('a compra de outra conta é recusada e a original não muda', async () => {
    const { store, sync, reads, planAt } = setup();
    reads('user-1', {});
    await sync('user-1');
    reads('user-2', {}, { readAt: minutesLater(1) });

    await expect(sync('user-2')).resolves.toBe('other_account');
    await expect(planAt(now)).resolves.toBe('PREMIUM');
    await expect(planAt(now, 'user-2')).resolves.toBe('FREE');
    expect(store.state.subscriptions.has('user-2')).toBe(false);
  });

  it('compra de teste só vale para as contas aceitas', async () => {
    const refused = setup();
    refused.reads('user-1', {}, { testPurchase: true });
    await expect(refused.sync('user-1')).resolves.toBe('no_subscription');
    await expect(refused.planAt(now)).resolves.toBe('FREE');

    const accepted = setup({ acceptsTestPurchases: true });
    accepted.reads('user-1', {}, { testPurchase: true });
    await expect(accepted.sync('user-1')).resolves.toBe('updated');
    await expect(accepted.planAt(now)).resolves.toBe('PREMIUM');
  });

  it('assinatura que sumiu do provedor vira expirada; quem nunca assinou fica como está', async () => {
    const { store, sync, reads, planAt } = setup();
    reads('user-1', {});
    await sync('user-1');
    reads('user-1', null, { readAt: minutesLater(1) });
    await expect(sync('user-1')).resolves.toBe('updated');
    await expect(planAt(now)).resolves.toBe('FREE');
    expect(store.state.subscriptions.get('user-1')).toMatchObject({ status: 'expired', willRenew: false });

    store.setPlan('user-2', 'PREMIUM');
    await expect(sync('user-2')).resolves.toBe('no_subscription');
    await expect(planAt(now, 'user-2')).resolves.toBe('PREMIUM');
  });

  it('não grava nada numa conta em exclusão', async () => {
    const { store, sync, reads } = setup();
    store.state.deletions.set('user-1', { accountHash: 'x', requestedAt: now, completedAt: null, revocation: null });
    reads('user-1', {});

    await expect(sync('user-1')).resolves.toBe('inactive_account');
    expect(store.state.subscriptions.size).toBe(0);
  });
});
