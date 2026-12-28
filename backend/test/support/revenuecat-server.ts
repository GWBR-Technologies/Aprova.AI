import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { revenueCatSubscriptionProvider } from '../../src/infrastructure/billing/revenuecat.subscription-provider.adapter.ts';

const PRODUCTS = [
  { id: 'prod_mensal', store_identifier: 'premium_mensal', subscription: { duration: 'P1M' } },
  { id: 'prod_anual', store_identifier: 'premium_anual', subscription: { duration: 'P1Y' } },
];

/** Assinatura no formato da API v2 (conferido na documentação em 28/12/2026), com dados inventados. */
export const remoteSubscription = (change: Record<string, unknown> = {}) => ({
  object: 'subscription',
  id: 'sub_1',
  customer_id: 'conta',
  original_customer_id: 'conta',
  product_id: 'prod_mensal',
  starts_at: Date.parse('2026-12-31T12:00:00Z'),
  current_period_starts_at: Date.parse('2026-12-31T12:00:00Z'),
  current_period_ends_at: Date.parse('2027-01-31T12:00:00Z'),
  ends_at: Date.parse('2027-01-31T12:00:00Z'),
  gives_access: true,
  pending_payment: false,
  auto_renewal_status: 'will_renew',
  status: 'active',
  entitlements: { object: 'list', items: [{ object: 'entitlement', id: 'entl_1', lookup_key: 'premium', products: { object: 'list', items: PRODUCTS } }] },
  environment: 'production',
  store: 'app_store',
  store_subscription_identifier: '12345678',
  ownership: 'purchased',
  management_url: null,
  ...change,
});

export type RemoteSubscription = ReturnType<typeof remoteSubscription>;
type Reply = { status: number; body: unknown } | 'hang';

export const missing: Reply = { status: 404, body: { type: 'resource_missing', message: 'não existe', retryable: false } };
const API_KEY = 'chave-de-teste';

/** Servidor local no lugar do RevenueCat: nenhuma chamada sai da máquina. `reply` troca a resposta normal. */
export async function startRevenueCat() {
  const customers = new Map<string, RemoteSubscription[]>();
  const requests: string[] = [];
  let reply: Reply | null = null;

  const normal = (method: string | undefined, userId: string): Reply => {
    const items = customers.get(userId);
    if (!items) return missing;
    if (method === 'DELETE') customers.delete(userId);
    return { status: 200, body: method === 'DELETE' ? { object: 'customer', id: userId, deleted_at: Date.now() } : { object: 'list', items, next_page: null } };
  };

  const server = createServer((req, res) => {
    requests.push(`${req.method} ${req.url}`);
    const userId = /^\/projects\/proj_1\/customers\/([^/?]+)/.exec(req.url ?? '')?.[1] ?? '';
    const refused: Reply = { status: 401, body: { type: 'authentication_error' } };
    const answer = reply ?? (req.headers.authorization === `Bearer ${API_KEY}` ? normal(req.method, userId) : refused);
    if (answer === 'hang') return;
    res.statusCode = answer.status;
    res.end(typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    customers,
    requests,
    setReply: (value: Reply | null) => (reply = value),
    provider: (now: () => Date, config: { apiKey?: string; timeoutMs?: number } = {}) =>
      revenueCatSubscriptionProvider({ apiKey: API_KEY, projectId: 'proj_1', timeoutMs: 2_000, now, url, ...config }),
    close() {
      server.closeAllConnections();
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
