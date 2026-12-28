import { grantOf } from '../../domain/billing/subscription.ts';
import type { StoredSubscription, SubscriptionProviderPort } from '../ports/subscription.port.ts';
import type { UnitOfWork } from '../ports/unit-of-work.port.ts';

type Deps = {
  uow: UnitOfWork;
  provider: SubscriptionProviderPort;
  now: () => Date;
  /** Compras de teste das lojas não custam nada: em produção, só valem para as contas listadas. */
  acceptsTestPurchases: (userId: string) => boolean;
};

export type SyncOutcome =
  | 'updated'
  | 'no_subscription'
  | 'stale_reading'
  | 'other_account' // a compra pertence a outra conta, que não muda
  | 'inactive_account';

/**
 * Lê a assinatura no provedor e atualiza, na mesma transação, a assinatura e o plano. Lê sempre o
 * estado atual, então a ordem e a repetição dos avisos não importam. Se a leitura falhar, nada muda e
 * o plano segue até a validade.
 */
export function makeSyncSubscriptionHandler(deps: Deps) {
  return async (userId: string): Promise<SyncOutcome> => {
    const reading = await deps.provider.getSubscriber(userId);
    const accepted = !reading.testPurchase || deps.acceptsTestPurchases(userId);
    const subscription = accepted ? reading.subscription : null;

    return deps.uow.run(async (tx) => {
      if (!(await tx.accounts.isActive(userId))) return 'inactive_account';

      let next: StoredSubscription;
      if (subscription) {
        const owner = await tx.subscriptions.ownerOf(subscription.store, subscription.purchaseId);
        if (owner && owner !== userId) return 'other_account';
        next = { ...subscription, readAt: reading.readAt };
      } else {
        const known = await tx.subscriptions.find(userId);
        if (!known) return 'no_subscription';
        next = { ...known, status: 'expired', graceEndsAt: null, willRenew: false, readAt: reading.readAt };
      }

      if (!(await tx.subscriptions.saveIfNewer(userId, next))) return 'stale_reading';
      await tx.entitlements.set(userId, grantOf(next), deps.now());
      return 'updated';
    });
  };
}
