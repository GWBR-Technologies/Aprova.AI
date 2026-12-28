import { hasBillingIssue, isOngoing, type Subscription } from '../../domain/billing/subscription.ts';
import type { EntitlementPort } from '../ports/entitlement.port.ts';
import type { SubscriptionReader } from '../ports/subscription.port.ts';

import type { EntitlementsView, SubscriptionView } from '@contracts/queries/get-entitlements.query.ts';

type Deps = {
  entitlements: EntitlementPort;
  subscriptions: SubscriptionReader;
  now: () => Date;
  monthlyLimit: number;
};

function viewOf(subscription: Subscription): SubscriptionView {
  const { store, period, willRenew, periodEndsAt } = subscription;
  return { store, period, willRenew, periodEndsAt: periodEndsAt.toISOString(), billingIssue: hasBillingIssue(subscription) };
}

// Exceção aprovada à regra "consultas só leem o read store": plano e cota precisam ser exatos,
// então são lidos do write store pela mesma EntitlementPort usada pelo SubmitEssay (§14 do guia).
export function makeGetEntitlementsHandler(deps: Deps) {
  return async (userId: string): Promise<EntitlementsView> => {
    const now = deps.now();
    const plan = await deps.entitlements.get(userId, now);
    const stored = await deps.subscriptions.find(userId);
    const subscription = stored && isOngoing(stored, now) ? viewOf(stored) : null;
    if (plan !== 'PREMIUM') return { plan, essayQuota: null, subscription, asOf: now.toISOString() };

    const usage = await deps.entitlements.essayQuotaUsage(userId, now);
    return {
      plan,
      essayQuota: { limit: deps.monthlyLimit, used: usage.used, resetsAt: usage.resetsAt.toISOString() },
      subscription,
      asOf: now.toISOString(),
    };
  };
}
