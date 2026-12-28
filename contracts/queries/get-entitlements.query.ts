export type Plan = 'FREE' | 'PREMIUM';

export type SubscriptionStore = 'APP_STORE' | 'PLAY_STORE';

export type SubscriptionPeriod = 'MONTHLY' | 'ANNUAL';

export type SubscriptionView = {
  store: SubscriptionStore;
  period: SubscriptionPeriod;
  willRenew: boolean;
  periodEndsAt: string; // ISO 8601 em UTC
  billingIssue: boolean; // em carência ou retenção: o app pede para atualizar o pagamento
};

export type EntitlementsView = {
  plan: Plan;
  essayQuota: {
    limit: number;
    used: number;
    resetsAt: string; // ISO 8601 em UTC
  } | null; // null quando o plano não dá direito à correção
  /** null quando não há assinatura, ou ela acabou. Em retenção vem preenchido, com plan FREE. */
  subscription: SubscriptionView | null;
  asOf: string; // ISO 8601 em UTC
};
