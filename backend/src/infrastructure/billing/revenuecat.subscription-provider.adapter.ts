import { z } from 'zod';

import type { SubscriberReading, SubscriptionProviderPort } from '../../application/ports/subscription.port.ts';
import type { Subscription, SubscriptionStatus } from '../../domain/billing/subscription.ts';

type Config = {
  apiKey: string;
  projectId: string;
  timeoutMs: number;
  now: () => Date;
  /** Permite apontar para um servidor falso nos testes. */
  url?: string;
};

const API_URL = 'https://api.revenuecat.com/v2';
/** O direito cadastrado no RevenueCat que os produtos do Premium liberam. */
const PREMIUM_ENTITLEMENT = 'premium';
// A API não diz quando a carência termina, só que a assinatura está nela. Cada leitura vale por este
// prazo, e a conciliação a renova enquanto a loja mantiver o acesso.
const GRACE_LEASE_MS = 24 * 60 * 60_000;
// Só quando o produto vem sem duração: nenhum mês tem mais dias do que isto.
const LONGEST_MONTH_MS = 32 * 24 * 60 * 60_000;

const STORES: Record<string, Subscription['store']> = { app_store: 'APP_STORE', play_store: 'PLAY_STORE' };
const RENEWING = ['will_renew', 'will_change_product', 'has_already_renewed'];

const listOf = <T>(item: z.ZodType<T>) => z.object({ items: z.array(item) });

// Situações, lojas e renovações ficam como texto: um valor novo no RevenueCat não pode derrubar a leitura.
const subscriptionSchema = z.object({
  id: z.string().min(1),
  product_id: z.string().nullish(),
  current_period_starts_at: z.number(),
  current_period_ends_at: z.number().nullish(),
  ends_at: z.number().nullish(),
  gives_access: z.boolean(),
  auto_renewal_status: z.string(),
  status: z.string(),
  environment: z.string(),
  store: z.string(),
  entitlements: listOf(
    z.object({
      lookup_key: z.string(),
      products: listOf(z.object({ id: z.string(), subscription: z.object({ duration: z.string().nullish() }).nullish() })).nullish(),
    }),
  ),
});

const responseSchema = listOf(subscriptionSchema);
const errorSchema = z.object({ type: z.string() });

type RemoteSubscription = z.infer<typeof subscriptionSchema>;

const isPremium = ({ entitlements }: RemoteSubscription) => entitlements.items.some((e) => e.lookup_key === PREMIUM_ENTITLEMENT);

/** Quem decide o acesso é gives_access; a situação só diz o motivo. Uma compra reembolsada chega sem acesso. */
function statusOf({ status, gives_access }: RemoteSubscription): SubscriptionStatus {
  if (gives_access) return ['in_grace_period', 'in_billing_retry'].includes(status) ? 'grace' : 'active';
  switch (status) {
    case 'in_grace_period':
    case 'in_billing_retry':
      return 'on_hold';
    case 'paused':
      return 'paused';
    case 'incomplete':
      return 'pending';
    default:
      return 'expired';
  }
}

const endOf = (s: RemoteSubscription) => s.ends_at ?? s.current_period_ends_at ?? s.current_period_starts_at;

function periodOf(s: RemoteSubscription): Subscription['period'] {
  const products = s.entitlements.items.flatMap((e) => e.products?.items ?? []);
  const duration = products.find((p) => p.id === s.product_id)?.subscription?.duration;
  if (duration) return duration === 'P1Y' ? 'ANNUAL' : 'MONTHLY';
  return (s.current_period_ends_at ?? endOf(s)) - s.current_period_starts_at > LONGEST_MONTH_MS ? 'ANNUAL' : 'MONTHLY';
}

function toSubscription(s: RemoteSubscription, store: Subscription['store'], readAt: Date): Subscription {
  const status = statusOf(s);
  const periodEndsAt = endOf(s);
  return {
    store,
    purchaseId: s.id,
    period: periodOf(s),
    status,
    periodEndsAt: new Date(periodEndsAt),
    graceEndsAt: status === 'grace' ? new Date(Math.max(periodEndsAt, readAt.getTime() + GRACE_LEASE_MS)) : null,
    willRenew: status !== 'expired' && RENEWING.includes(s.auto_renewal_status),
  };
}

/** A que dá acesso vem antes; depois, a compra real antes da de teste; depois, a que termina mais tarde. */
const byRelevance = (a: RemoteSubscription, b: RemoteSubscription) =>
  Number(b.gives_access) - Number(a.gives_access) ||
  Number(b.environment === 'production') - Number(a.environment === 'production') ||
  endOf(b) - endOf(a);

/**
 * Adaptador da API v2 do RevenueCat, com o fetch nativo. O cliente é a conta do app, pelo userId. As
 * mensagens de erro só têm o status: o corpo da resposta nunca é repassado.
 */
export function revenueCatSubscriptionProvider(config: Config): SubscriptionProviderPort {
  const customerUrl = (userId: string) =>
    `${config.url ?? API_URL}/projects/${encodeURIComponent(config.projectId)}/customers/${encodeURIComponent(userId)}`;

  /** null quando o RevenueCat não conhece a conta. */
  async function call(method: 'GET' | 'DELETE', url: string): Promise<{ body: unknown } | null> {
    let status: number;
    let body: unknown;
    try {
      const response = await fetch(url, {
        method,
        headers: { accept: 'application/json', authorization: `Bearer ${config.apiKey}` },
        signal: AbortSignal.timeout(config.timeoutMs),
      });
      status = response.status;
      body = await response.json().catch(() => null);
    } catch {
      throw new Error('RevenueCat: tempo limite ou falha de conexão');
    }
    if (status === 200) return { body };
    // Um 404 sem este tipo vem de um endereço errado, e não pode tirar o Premium de ninguém.
    if (status === 404 && errorSchema.safeParse(body).data?.type === 'resource_missing') return null;
    throw new Error(`RevenueCat: status ${status}`);
  }

  return {
    async getSubscriber(userId): Promise<SubscriberReading> {
      // A resposta não traz a hora da leitura. A de antes do pedido nunca é mais nova que o estado lido.
      const readAt = config.now();
      const response = await call('GET', `${customerUrl(userId)}/subscriptions?limit=100`);
      if (!response) return { readAt, subscription: null, testPurchase: false };

      const parsed = responseSchema.safeParse(response.body);
      if (!parsed.success) throw new Error('RevenueCat: resposta fora do formato esperado');

      const [current] = parsed.data.items.filter((s) => isPremium(s) && STORES[s.store]).sort(byRelevance);
      const store = current && STORES[current.store];
      if (!store) return { readAt, subscription: null, testPurchase: false };
      return { readAt, subscription: toSubscription(current, store, readAt), testPurchase: current.environment !== 'production' };
    },

    async deleteSubscriber(userId) {
      await call('DELETE', customerUrl(userId));
    },
  };
}
