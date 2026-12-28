import type { SubscriptionProviderPort } from '../../application/ports/subscription.port.ts';

/** Sem provedor configurado ninguém compra, então não há cliente a apagar na exclusão da conta. */
export const unconfiguredSubscriberRemoval: Pick<SubscriptionProviderPort, 'deleteSubscriber'> = {
  deleteSubscriber: async () => undefined,
};
