/**
 * Situação da assinatura na loja. Cancelar só desliga a renovação: a assinatura continua `active`,
 * com `willRenew` falso, até o fim do período pago.
 */
export const SUBSCRIPTION_STATUSES = ['active', 'grace', 'on_hold', 'pending', 'paused', 'expired', 'refunded'] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export type Subscription = {
  store: 'APP_STORE' | 'PLAY_STORE';
  /** Identificador da compra original na loja: o mesmo em todas as renovações. */
  purchaseId: string;
  period: 'MONTHLY' | 'ANNUAL';
  status: SubscriptionStatus;
  periodEndsAt: Date;
  /** Só na carência: até quando a loja mantém o acesso enquanto tenta cobrar. */
  graceEndsAt: Date | null;
  willRenew: boolean;
};

export type Grant = { plan: 'FREE' | 'PREMIUM'; validUntil: Date | null };

const FREE: Grant = { plan: 'FREE', validUntil: null };

/** Regras da loja para o plano. O Premium sempre tem validade: sem notícia da loja, ele vence sozinho. */
export function grantOf({ status, periodEndsAt, graceEndsAt }: Subscription): Grant {
  switch (status) {
    case 'active':
      return { plan: 'PREMIUM', validUntil: periodEndsAt };
    case 'grace':
      return { plan: 'PREMIUM', validUntil: graceEndsAt ?? periodEndsAt };
    case 'on_hold':
    case 'pending':
    case 'paused':
    case 'expired':
    case 'refunded':
      return FREE;
  }
}

/**
 * A assinatura segue em curso para o aluno. Na retenção o plano já é FREE, mas ela ainda pode ser
 * recuperada. A que venceu sem notícia da loja não conta.
 */
export function isOngoing(subscription: Subscription, at: Date): boolean {
  const { validUntil } = grantOf(subscription);
  return subscription.status === 'on_hold' || (validUntil !== null && validUntil > at);
}

/** A cobrança falhou e a loja ainda tenta de novo. */
export const hasBillingIssue = ({ status }: Subscription) => status === 'grace' || status === 'on_hold';
