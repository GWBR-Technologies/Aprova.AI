import { compareAnnual, REFERENCE_PRICES } from './premium-offer';

describe('premium-offer', () => {
  it('o anual de referência dá 15% de desconto sobre doze mensalidades', () => {
    const { perMonth, saving, savingPercent } = compareAnnual(REFERENCE_PRICES);

    expect(savingPercent).toBe(15);
    expect(perMonth).toBeCloseTo(33.99, 2);
    expect(saving).toBeCloseTo(71.98, 2);
  });

  it('não anuncia economia quando o anual sai mais caro', () => {
    const prices = { monthly: { amount: 10, label: 'R$ 10,00' }, annual: { amount: 130, label: 'R$ 130,00' } };

    expect(compareAnnual(prices)).toMatchObject({ saving: 0, savingPercent: 0 });
  });

  it('o texto de cada preço corresponde ao valor', () => {
    for (const { amount, label } of Object.values(REFERENCE_PRICES)) {
      expect(label).toBe(`R$\u00a0${amount.toFixed(2).replace('.', ',')}`);
    }
  });
});
