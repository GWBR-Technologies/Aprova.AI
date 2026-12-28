import type { SubscriberReading, SubscriptionProviderPort } from '../../src/application/ports/subscription.port.ts';

/** Provedor de assinaturas em memória. Uma conta sem leitura nunca comprou; `fail` simula o provedor fora do ar. */
export function fakeSubscriptionProvider(now: () => Date) {
  const readings = new Map<string, SubscriberReading>();
  let failing = false;
  return {
    readings,
    fail(value: boolean) {
      failing = value;
    },
    async getSubscriber(userId: string) {
      if (failing) throw new Error('Provedor fora do ar');
      return readings.get(userId) ?? { readAt: now(), subscription: null, testPurchase: false };
    },
  } satisfies SubscriptionProviderPort & Record<string, unknown>;
}
