import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { missing, type RemoteSubscription, remoteSubscription, startRevenueCat } from '../support/revenuecat-server.ts';

const NOW = new Date('2027-01-10T12:00:00Z');
const USER = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const DAY = 24 * 60 * 60_000;

let revenueCat: Awaited<ReturnType<typeof startRevenueCat>>;
beforeAll(async () => {
  revenueCat = await startRevenueCat();
});
afterAll(() => revenueCat.close());
beforeEach(() => {
  revenueCat.customers.clear();
  revenueCat.requests.length = 0;
  revenueCat.setReply(null);
});

const read = (...items: RemoteSubscription[]) => {
  revenueCat.customers.set(USER, items);
  return revenueCat.provider(() => NOW).getSubscriber(USER);
};

describe('adaptador do RevenueCat', () => {
  it('lê a assinatura ativa da conta', async () => {
    await expect(read(remoteSubscription())).resolves.toEqual({
      readAt: NOW,
      testPurchase: false,
      subscription: {
        store: 'APP_STORE',
        purchaseId: 'sub_1',
        period: 'MONTHLY',
        status: 'active',
        periodEndsAt: new Date('2027-01-31T12:00:00Z'),
        graceEndsAt: null,
        willRenew: true,
      },
    });
    expect(revenueCat.requests).toEqual([`GET /projects/proj_1/customers/${USER}/subscriptions?limit=100`]);
  });

  it.each([
    ['active', true, 'active'],
    ['trialing', true, 'active'],
    ['in_grace_period', true, 'grace'],
    ['in_billing_retry', false, 'on_hold'],
    ['paused', false, 'paused'],
    ['incomplete', false, 'pending'],
    ['expired', false, 'expired'],
    ['active', false, 'expired'], // reembolsada: a API só tira o acesso
    ['unknown', true, 'active'],
    ['situação nova', false, 'expired'],
  ])('situação %s com acesso %s vira %s', async (status, gives_access, expected) => {
    const { subscription } = await read(remoteSubscription({ status, gives_access }));
    expect(subscription?.status).toBe(expected);
  });

  it('na carência, a leitura vale por um dia, porque a API não diz quando ela termina', async () => {
    const ended = Date.parse('2027-01-08T12:00:00Z');
    const { subscription } = await read(remoteSubscription({ status: 'in_grace_period', current_period_ends_at: ended, ends_at: ended }));
    expect(subscription).toMatchObject({ status: 'grace', periodEndsAt: new Date(ended), graceEndsAt: new Date(NOW.getTime() + DAY) });
  });

  it.each([
    ['will_renew', true],
    ['will_change_product', true],
    ['has_already_renewed', true],
    ['will_not_renew', false],
    ['will_pause', false],
    ['requires_price_increase_consent', false],
  ])('renovação %s vira %s', async (auto_renewal_status, expected) => {
    expect((await read(remoteSubscription({ auto_renewal_status }))).subscription?.willRenew).toBe(expected);
  });

  it('a renovação antecipada já vale até o fim do período seguinte', async () => {
    const ends_at = Date.parse('2027-02-28T12:00:00Z');
    const { subscription } = await read(remoteSubscription({ auto_renewal_status: 'has_already_renewed', ends_at }));
    expect(subscription?.periodEndsAt).toEqual(new Date(ends_at));
  });

  it('reconhece o plano anual do Google Play pela duração do produto', async () => {
    const { subscription } = await read(remoteSubscription({ store: 'play_store', product_id: 'prod_anual' }));
    expect(subscription).toMatchObject({ store: 'PLAY_STORE', period: 'ANNUAL' });
  });

  it('sem a duração do produto, usa o tamanho do período', async () => {
    const yearEnd = Date.parse('2027-12-31T12:00:00Z');
    const unknown = { product_id: 'prod_sem_cadastro' };
    expect((await read(remoteSubscription(unknown))).subscription?.period).toBe('MONTHLY');
    expect((await read(remoteSubscription({ ...unknown, current_period_ends_at: yearEnd, ends_at: yearEnd }))).subscription?.period).toBe('ANNUAL');
  });

  it('a pausada sem data de volta não derruba a leitura', async () => {
    const { subscription } = await read(remoteSubscription({ status: 'paused', gives_access: false, current_period_ends_at: null, ends_at: null }));
    expect(subscription).toMatchObject({ status: 'paused', periodEndsAt: new Date('2026-12-31T12:00:00Z') });
  });

  it('escolhe a que dá acesso, depois a compra real, depois a que termina mais tarde', async () => {
    const old = remoteSubscription({ id: 'antiga', status: 'expired', gives_access: false, ends_at: Date.parse('2028-01-01T00:00:00Z') });
    const sandbox = remoteSubscription({ id: 'teste', environment: 'sandbox', ends_at: Date.parse('2027-12-01T00:00:00Z') });
    const short = remoteSubscription({ id: 'curta', ends_at: Date.parse('2027-01-20T00:00:00Z') });
    const long = remoteSubscription({ id: 'longa' });

    expect((await read(old, sandbox, short, long)).subscription?.purchaseId).toBe('longa');
    const test = await read(old, sandbox);
    expect(test.subscription?.purchaseId).toBe('teste');
    expect(test.testPurchase).toBe(true);
  });

  it('ignora outra loja e produto que não libera o Premium', async () => {
    const other = { object: 'list', items: [{ object: 'entitlement', id: 'entl_2', lookup_key: 'outro', products: { object: 'list', items: [] } }] };
    await expect(read(remoteSubscription({ store: 'promotional' }), remoteSubscription({ entitlements: other }))).resolves.toEqual({
      readAt: NOW,
      subscription: null,
      testPurchase: false,
    });
  });

  it('conta que o provedor não conhece não tem assinatura, e apagá-la de novo não falha', async () => {
    const provider = revenueCat.provider(() => NOW);
    await expect(provider.getSubscriber(USER)).resolves.toMatchObject({ subscription: null });
    await expect(provider.deleteSubscriber(USER)).resolves.toBeUndefined();
  });

  it('apaga o cliente', async () => {
    revenueCat.customers.set(USER, [remoteSubscription()]);
    await revenueCat.provider(() => NOW).deleteSubscriber(USER);
    expect(revenueCat.customers.has(USER)).toBe(false);
    expect(revenueCat.requests).toEqual([`DELETE /projects/proj_1/customers/${USER}`]);
  });

  it.each([
    ['endereço errado', { status: 404, body: '<html>detalhe</html>' }, 'RevenueCat: status 404'],
    ['limite de consultas', { status: 429, body: { type: 'rate_limit_error', message: 'detalhe' } }, 'RevenueCat: status 429'],
    ['provedor fora do ar', { status: 503, body: 'detalhe' }, 'RevenueCat: status 503'],
    ['resposta inesperada', { status: 200, body: { items: [{ detalhe: 1 }] } }, 'RevenueCat: resposta fora do formato esperado'],
  ])('%s é falha, e não falta de assinatura; o corpo não aparece no erro', async (_, reply, message) => {
    revenueCat.setReply(reply);
    await expect(revenueCat.provider(() => NOW).getSubscriber(USER)).rejects.toThrow(new Error(message));
  });

  it('chave recusada e demora também são falhas, sem mostrar a chave', async () => {
    await expect(revenueCat.provider(() => NOW, { apiKey: 'chave-errada' }).getSubscriber(USER)).rejects.toThrow(/^RevenueCat: status 401$/);
    revenueCat.setReply('hang');
    await expect(revenueCat.provider(() => NOW, { timeoutMs: 50 }).getSubscriber(USER)).rejects.toThrow(/^RevenueCat: tempo limite/);
    revenueCat.setReply(missing);
    await expect(revenueCat.provider(() => NOW).getSubscriber(USER)).resolves.toMatchObject({ subscription: null });
  });
});
