export type PlanPeriod = 'monthly' | 'annual';

export type PlanPrice = {
  /** Valor cobrado a cada período, usado nas contas da comparação. */
  amount: number;
  /** O mesmo valor como aparece na tela. */
  label: string;
};

export type PremiumPrices = Record<PlanPeriod, PlanPrice>;

/**
 * Preços definidos para o Premium em 28/12/2026. A loja pode ajustá-los às faixas dela: com a
 * compra ligada, a tela passa a mostrar o que a loja informar.
 */
export const REFERENCE_PRICES: PremiumPrices = {
  monthly: { amount: 39.99, label: 'R$\u00a039,99' },
  annual: { amount: 407.9, label: 'R$\u00a0407,90' },
};

/** Quanto o plano anual sai por mês e quanto economiza em relação a doze mensalidades. */
export function compareAnnual({ monthly, annual }: PremiumPrices) {
  const twelveMonths = monthly.amount * 12;
  const saving = Math.max(twelveMonths - annual.amount, 0);
  return {
    perMonth: annual.amount / 12,
    saving,
    savingPercent: Math.round((saving / twelveMonths) * 100),
  };
}
