import Purchases, { PURCHASES_ERROR_CODE, type PurchasesPackage } from 'react-native-purchases';

import type { PlanPeriod, PremiumPrices } from './premium-offer';
import { storeApiKey } from './store-config';

// Só o que acontece na loja. Quem diz se o aluno é Premium é sempre o servidor.

export type StoreOffer = {
  prices: PremiumPrices;
  packages: Record<PlanPeriod, PurchasesPackage>;
  /** Equivalente mensal do plano anual, já formatado pela loja. */
  annualPerMonth: string | null;
  currency: string;
};

export type PurchaseOutcome = 'purchased' | 'cancelled' | 'pending' | 'other-account' | 'owned' | 'failed';
export type RestoreOutcome = 'restored' | 'nothing' | 'other-account' | 'failed';

let configured = false;
let identified: string | null = null;

/** A biblioteca usa o id da conta, e a troca de conta acontece antes de qualquer operação. */
export async function connectStore(userId: string): Promise<void> {
  const apiKey = storeApiKey();
  if (!apiKey) throw new Error('STORE_NOT_CONFIGURED');
  if (!configured) {
    Purchases.configure({ apiKey, appUserID: userId });
    configured = true;
  } else if (identified !== userId) await Purchases.logIn(userId);
  identified = userId;
}

/** Depois da exclusão da conta, a biblioteca esquece o id, para não recriar o cliente apagado. */
export async function disconnectStore(): Promise<void> {
  if (identified === null) return;
  await Purchases.logOut();
  identified = null;
}

/** Os planos da oferta atual do RevenueCat; `null` quando a loja não tem os dois. */
export async function loadStoreOffer(userId: string): Promise<StoreOffer | null> {
  await connectStore(userId);
  const { current } = await Purchases.getOfferings();
  const { monthly, annual } = current ?? {};
  if (!monthly || !annual) return null;
  return {
    prices: {
      monthly: { amount: monthly.product.price, label: monthly.product.priceString },
      annual: { amount: annual.product.price, label: annual.product.priceString },
    },
    packages: { monthly, annual },
    annualPerMonth: annual.product.pricePerMonthString,
    currency: annual.product.currencyCode,
  };
}

const errorCode = (error: unknown) => (error as { code?: PURCHASES_ERROR_CODE } | null)?.code;

export async function purchasePlan(userId: string, plan: PurchasesPackage): Promise<PurchaseOutcome> {
  try {
    await connectStore(userId);
    await Purchases.purchasePackage(plan);
    return 'purchased';
  } catch (error) {
    switch (errorCode(error)) {
      case PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR:
        return 'cancelled';
      case PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR:
        return 'pending';
      case PURCHASES_ERROR_CODE.RECEIPT_ALREADY_IN_USE_ERROR:
        return 'other-account';
      case PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR:
        return 'owned';
      default:
        return 'failed';
    }
  }
}

export async function restorePurchases(userId: string): Promise<RestoreOutcome> {
  try {
    await connectStore(userId);
    const info = await Purchases.restorePurchases();
    return info.activeSubscriptions.length > 0 ? 'restored' : 'nothing';
  } catch (error) {
    return errorCode(error) === PURCHASES_ERROR_CODE.RECEIPT_ALREADY_IN_USE_ERROR ? 'other-account' : 'failed';
  }
}
