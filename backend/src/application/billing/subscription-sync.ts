import type { SubscriptionSyncRequested } from '@contracts/events/subscription.event.ts';

type Origin = { userId: string; eventId: string; correlationId: string; causationId: string; at: Date };

/** Pede ao Worker que leia a assinatura da conta no provedor. */
export const subscriptionSyncRequested = ({ userId, eventId, correlationId, causationId, at }: Origin): SubscriptionSyncRequested => ({
  eventId,
  type: 'SubscriptionSyncRequested',
  version: 1,
  occurredAt: at.toISOString(),
  aggregateId: userId,
  aggregateVersion: 1,
  correlationId,
  causationId,
  payload: { userId },
});
