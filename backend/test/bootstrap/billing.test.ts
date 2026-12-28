import { afterEach, describe, expect, it, vi } from 'vitest';

import { subscriptionProviderFromEnv, testPurchasePolicyFromEnv, webhookAuthorizationFromEnv } from '../../src/bootstrap/billing.ts';

const USER = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const now = () => new Date();

afterEach(() => vi.unstubAllEnvs());

describe('configuração da assinatura', () => {
  it('confere o cabeçalho inteiro dos avisos, e sem a variável não há rota', () => {
    vi.stubEnv('REVENUECAT_WEBHOOK_AUTHORIZATION', '');
    expect(webhookAuthorizationFromEnv()).toBeNull();
    vi.stubEnv('REVENUECAT_WEBHOOK_AUTHORIZATION', 'Bearer segredo');
    const isAuthorized = webhookAuthorizationFromEnv();
    expect(['Bearer segredo', 'segredo', 'Bearer segredo ', ''].map((header) => isAuthorized?.(header))).toEqual([true, false, false, false]);
  });

  it('liga o provedor só com a chave e o projeto', () => {
    vi.stubEnv('REVENUECAT_SECRET_API_KEY', '');
    vi.stubEnv('REVENUECAT_PROJECT_ID', '');
    expect(subscriptionProviderFromEnv(now)).toBeNull();
    vi.stubEnv('REVENUECAT_SECRET_API_KEY', 'chave');
    expect(() => subscriptionProviderFromEnv(now)).toThrow('REVENUECAT_PROJECT_ID');
    vi.stubEnv('REVENUECAT_PROJECT_ID', 'proj_1');
    expect(subscriptionProviderFromEnv(now)).not.toBeNull();
  });

  it.each(['production', ''])('com NODE_ENV "%s", a compra de teste só vale para as contas listadas', (nodeEnv) => {
    vi.stubEnv('NODE_ENV', nodeEnv);
    expect(testPurchasePolicyFromEnv()(USER)).toBe(false);
    vi.stubEnv('SUBSCRIPTION_TEST_ACCOUNTS', ` ${USER.toUpperCase()} `);
    expect(testPurchasePolicyFromEnv()(USER)).toBe(true);
    expect(testPurchasePolicyFromEnv()('0b6f9a52-6d0f-4c51-9c8e-3f1f6a5b7c11')).toBe(false);
  });

  it('em desenvolvimento a compra de teste vale para todas, e uma lista malformada derruba a partida', () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(testPurchasePolicyFromEnv()(USER)).toBe(true);
    vi.stubEnv('SUBSCRIPTION_TEST_ACCOUNTS', 'aluno@exemplo.com');
    expect(() => testPurchasePolicyFromEnv()).toThrow(/^Variável de ambiente inválida: SUBSCRIPTION_TEST_ACCOUNTS$/);
  });
});
