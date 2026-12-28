import { describe, expect, it } from 'vitest';

import { grantOf, hasBillingIssue, isOngoing, type Subscription } from './subscription.ts';

const periodEndsAt = new Date('2027-01-31T12:00:00Z');
const graceEndsAt = new Date('2027-02-16T12:00:00Z');
const active: Subscription = { store: 'PLAY_STORE', purchaseId: 'compra-1', period: 'MONTHLY', status: 'active', periodEndsAt, graceEndsAt: null, willRenew: true };

describe('da loja para o plano', () => {
  it('libera até o fim do período, mesmo com a renovação desligada', () => {
    expect(grantOf(active)).toEqual({ plan: 'PREMIUM', validUntil: periodEndsAt });
    expect(grantOf({ ...active, willRenew: false })).toEqual({ plan: 'PREMIUM', validUntil: periodEndsAt });
  });

  it('na carência, libera até o fim dela', () => {
    expect(grantOf({ ...active, status: 'grace', graceEndsAt })).toEqual({ plan: 'PREMIUM', validUntil: graceEndsAt });
  });

  it.each(['on_hold', 'pending', 'paused', 'expired', 'refunded'] as const)('%s não libera, mesmo com o período em curso', (status) => {
    expect(grantOf({ ...active, status })).toEqual({ plan: 'FREE', validUntil: null });
  });
});

describe('assinatura em curso', () => {
  const during = new Date('2027-01-15T12:00:00Z');
  const inGrace = new Date('2027-02-05T12:00:00Z');

  it('inclui a carência e a retenção, com o problema de cobrança', () => {
    const grace: Subscription = { ...active, status: 'grace', graceEndsAt };
    const onHold: Subscription = { ...active, status: 'on_hold' };
    expect([isOngoing(active, during), isOngoing(grace, inGrace), isOngoing(onHold, graceEndsAt)]).toEqual([true, true, true]);
    expect([hasBillingIssue(active), hasBillingIssue(grace), hasBillingIssue(onHold)]).toEqual([false, true, true]);
  });

  it('exclui a que venceu sem notícia da loja e as encerradas', () => {
    expect(isOngoing(active, periodEndsAt)).toBe(false);
    expect(isOngoing({ ...active, status: 'expired' }, during)).toBe(false);
    expect(isOngoing({ ...active, status: 'refunded' }, during)).toBe(false);
  });
});
