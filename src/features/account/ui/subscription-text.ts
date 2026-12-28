import type { SubscriptionView } from '@contracts/queries/get-entitlements.query';

import { formatDayMonthYear } from '@/hooks/format-day-month';

export const BILLING_ISSUE = 'A loja não conseguiu cobrar a sua assinatura. Atualize o pagamento para não perder o Premium.';

/** Período e o que acontece na data: renova ou termina. */
export function describeSubscription({ period, willRenew, periodEndsAt }: SubscriptionView): string {
  const plan = period === 'ANNUAL' ? 'anual' : 'mensal';
  return `Assinatura ${plan}: ${willRenew ? 'renova' : 'termina'} em ${formatDayMonthYear(periodEndsAt)}.`;
}
