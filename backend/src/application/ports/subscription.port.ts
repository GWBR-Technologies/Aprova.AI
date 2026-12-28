import type { Subscription, SubscriptionStatus } from '../../domain/billing/subscription.ts';

import type { SubscriptionStore } from '@contracts/queries/get-entitlements.query.ts';

/** Assinatura guardada, com a hora em que o provedor a informou. */
export type StoredSubscription = Subscription & { readAt: Date };

export interface SubscriptionReader {
  find(userId: string): Promise<StoredSubscription | null>;
}

export interface SubscriptionRepository extends SubscriptionReader {
  /** Conta a que a compra pertence, ou null se ela ainda não foi registrada. */
  ownerOf(store: SubscriptionStore, purchaseId: string): Promise<string | null>;
  /**
   * Grava só se a leitura for mais nova que a registrada; false quando não gravou. Falha se a compra
   * já for de outra conta.
   */
  saveIfNewer(userId: string, subscription: StoredSubscription): Promise<boolean>;
  /** Contas nestas situações sem leitura, nem pedido de leitura, desde `since`. A leitura mais antiga vem antes. */
  findUnchecked(filter: { statuses: SubscriptionStatus[]; endingBefore?: Date; since: Date }, limit: number): Promise<string[]>;
}

export type SubscriberReading = {
  /** Hora da leitura no provedor, e não a da chegada: é ela que ordena as leituras. */
  readAt: Date;
  subscription: Subscription | null;
  /** A compra foi feita no ambiente de teste da loja. */
  testPurchase: boolean;
};

/** Quem conhece o estado das assinaturas nas lojas. Falhas são transitórias: o chamador tenta de novo. */
export interface SubscriptionProviderPort {
  getSubscriber(userId: string): Promise<SubscriberReading>;
  /** Apaga a conta e o histórico dela no provedor. A assinatura na loja continua. Repetir é seguro. */
  deleteSubscriber(userId: string): Promise<void>;
}
