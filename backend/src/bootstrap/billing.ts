import { createHash, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

import type { SubscriptionProviderPort } from '../application/ports/subscription.port.ts';
import { revenueCatSubscriptionProvider } from '../infrastructure/billing/revenuecat.subscription-provider.adapter.ts';
import { optionalEnv, requireEnv } from './env.ts';
import { isDevelopmentOrTest } from './local-only.ts';

const TIMEOUT_MS = 10_000;

const sha256 = (value: string) => createHash('sha256').update(value).digest();

/** Confere o cabeçalho dos avisos do RevenueCat. Sem a variável, devolve null e a rota não existe. */
export function webhookAuthorizationFromEnv(): ((header: string) => boolean) | null {
  const expected = optionalEnv('REVENUECAT_WEBHOOK_AUTHORIZATION');
  if (expected === undefined) return null;
  const hash = sha256(expected);
  return (header) => timingSafeEqual(hash, sha256(header));
}

/** Sem as duas variáveis, devolve null. Só uma delas é erro de configuração. */
export function subscriptionProviderFromEnv(now: () => Date): SubscriptionProviderPort | null {
  if (!optionalEnv('REVENUECAT_SECRET_API_KEY') && !optionalEnv('REVENUECAT_PROJECT_ID')) return null;
  return revenueCatSubscriptionProvider({
    apiKey: requireEnv('REVENUECAT_SECRET_API_KEY'),
    projectId: requireEnv('REVENUECAT_PROJECT_ID'),
    timeoutMs: TIMEOUT_MS,
    now,
  });
}

/**
 * Contas cuja compra de teste libera o Premium. Em desenvolvimento e teste valem todas; fora daí, só
 * as de SUBSCRIPTION_TEST_ACCOUNTS, como a que a revisão da Apple usa.
 */
export function testPurchasePolicyFromEnv(): (userId: string) => boolean {
  const listed = (optionalEnv('SUBSCRIPTION_TEST_ACCOUNTS') ?? '').split(',').map((id) => id.trim().toLowerCase()).filter(Boolean);
  if (!z.array(z.uuid()).safeParse(listed).success) throw new Error('Variável de ambiente inválida: SUBSCRIPTION_TEST_ACCOUNTS');
  if (isDevelopmentOrTest()) return () => true;
  return (userId) => listed.includes(userId);
}
