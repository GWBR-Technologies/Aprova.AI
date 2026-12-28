import type { PurchasesPackage } from 'react-native-purchases';

const mockConfigure = jest.fn();
const mockLogIn = jest.fn(async (_userId: string) => undefined);
const mockLogOut = jest.fn(async () => undefined);
const mockOfferings = jest.fn<Promise<unknown>, []>();
const mockPurchase = jest.fn<Promise<unknown>, [unknown]>(async () => undefined);
const mockRestore = jest.fn<Promise<unknown>, []>();

jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    configure: (config: unknown) => mockConfigure(config),
    logIn: (userId: string) => mockLogIn(userId),
    logOut: () => mockLogOut(),
    getOfferings: () => mockOfferings(),
    purchasePackage: (plan: unknown) => mockPurchase(plan),
    restorePurchases: () => mockRestore(),
  },
  PURCHASES_ERROR_CODE: {
    PURCHASE_CANCELLED_ERROR: '1',
    PAYMENT_PENDING_ERROR: '20',
    RECEIPT_ALREADY_IN_USE_ERROR: '7',
    PRODUCT_ALREADY_PURCHASED_ERROR: '6',
  },
}));

// Cada teste lê o módulo de novo, para a conta identificada não passar de um para o outro.
function loadStore() {
  let store!: typeof import('./store');
  jest.isolateModules(() => {
    store = jest.requireActual<typeof import('./store')>('./store');
  });
  return store;
}

const pack = (price: number, label: string, perMonth: string | null = null) =>
  ({ product: { price, priceString: label, pricePerMonthString: perMonth, currencyCode: 'BRL' } }) as unknown as PurchasesPackage;

describe('loja', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'appl_teste';
    process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY = 'goog_teste';
    mockOfferings.mockResolvedValue({ current: { monthly: pack(39.9, 'R$ 39,90'), annual: pack(399, 'R$ 399,00', 'R$ 33,25') } });
  });

  afterAll(() => {
    delete process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
    delete process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
  });

  it('usa o id da conta e troca de conta antes da operação seguinte', async () => {
    const { loadStoreOffer } = loadStore();

    await loadStoreOffer('u1');
    await loadStoreOffer('u1');
    await loadStoreOffer('u2');

    expect(mockConfigure).toHaveBeenCalledTimes(1);
    expect(mockConfigure).toHaveBeenCalledWith(expect.objectContaining({ appUserID: 'u1' }));
    expect(mockLogIn).toHaveBeenCalledTimes(1);
    expect(mockLogIn).toHaveBeenCalledWith('u2');
  });

  it('pode ser ligada na entrada do app, antes de qualquer tela', async () => {
    await loadStore().connectStore('u1');

    expect(mockConfigure).toHaveBeenCalledWith({ apiKey: expect.stringMatching(/^(appl|goog)_teste$/), appUserID: 'u1' });
    expect(mockOfferings).not.toHaveBeenCalled();
  });

  it('depois da conta excluída, sai da biblioteca e entra de novo na conta seguinte', async () => {
    const { connectStore, disconnectStore } = loadStore();

    await disconnectStore();
    expect(mockLogOut).not.toHaveBeenCalled();

    await connectStore('u1');
    await disconnectStore();
    await connectStore('u2');

    expect(mockLogOut).toHaveBeenCalledTimes(1);
    expect(mockConfigure).toHaveBeenCalledTimes(1);
    expect(mockLogIn).toHaveBeenCalledWith('u2');
  });

  it('lê os preços da oferta atual, como a loja os escreve', async () => {
    const offer = await loadStore().loadStoreOffer('u1');

    expect(offer?.prices).toEqual({ monthly: { amount: 39.9, label: 'R$ 39,90' }, annual: { amount: 399, label: 'R$ 399,00' } });
    expect(offer?.annualPerMonth).toBe('R$ 33,25');
  });

  it('sem os dois planos, não há oferta', async () => {
    mockOfferings.mockResolvedValue({ current: { monthly: pack(1, 'R$ 1,00'), annual: null } });

    expect(await loadStore().loadStoreOffer('u1')).toBeNull();
  });

  it('sem chave, não configura a biblioteca', async () => {
    delete process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
    delete process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;

    await expect(loadStore().loadStoreOffer('u1')).rejects.toThrow('STORE_NOT_CONFIGURED');
    expect(mockConfigure).not.toHaveBeenCalled();
  });

  it.each([
    ['1', 'cancelled'],
    ['20', 'pending'],
    ['7', 'other-account'],
    ['6', 'owned'],
    ['2', 'failed'],
  ])('o erro %s da compra vira "%s"', async (code, outcome) => {
    mockPurchase.mockRejectedValueOnce({ code });

    expect(await loadStore().purchasePlan('u1', pack(1, 'R$ 1,00'))).toBe(outcome);
  });

  it('a compra concluída e a restauração com e sem assinatura', async () => {
    const { purchasePlan, restorePurchases } = loadStore();
    expect(await purchasePlan('u1', pack(1, 'R$ 1,00'))).toBe('purchased');

    mockRestore.mockResolvedValueOnce({ activeSubscriptions: ['premium:mensal'] }).mockResolvedValueOnce({ activeSubscriptions: [] });
    expect(await restorePurchases('u1')).toBe('restored');
    expect(await restorePurchases('u1')).toBe('nothing');

    mockRestore.mockRejectedValueOnce({ code: '7' });
    expect(await restorePurchases('u1')).toBe('other-account');
  });
});
