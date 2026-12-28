import { useEffect, useState } from 'react';
import type { PurchasesPackage } from 'react-native-purchases';

import { purchasePlan, restorePurchases } from '@/core/billing/store';
import { requestEntitlementsRefresh } from '@/core/billing/subscription';

import { usePlan } from './use-plan.query';

const POLL_MS = 3_000;
export const CONFIRMATION_TIMEOUT_MS = 60_000;

export type PurchaseNotice = 'pending' | 'other-account' | 'owned' | 'failed' | 'nothing' | 'restore-failed';

/**
 * Compra e restauração. Depois delas, o app pede ao servidor que leia a assinatura e espera o plano
 * virar Premium: a resposta da loja, sozinha, não libera nada.
 */
export function usePurchase(userId: string) {
  const [busy, setBusy] = useState<'purchase' | 'restore' | null>(null);
  const [notice, setNotice] = useState<PurchaseNotice | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [delayed, setDelayed] = useState(false);
  const plan = usePlan(userId, { pollUntilPremiumMs: confirming && !delayed ? POLL_MS : false });
  const active = plan.data?.plan === 'PREMIUM';

  useEffect(() => {
    if (!confirming || active) return;
    const timer = setTimeout(() => setDelayed(true), CONFIRMATION_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [confirming, active]);

  async function confirm() {
    setConfirming(true);
    setDelayed(false);
    // Se o pedido não sair, o aviso do RevenueCat ao servidor libera o plano do mesmo jeito.
    await requestEntitlementsRefresh(userId).catch(() => undefined);
  }

  async function buy(pack: PurchasesPackage) {
    setBusy('purchase');
    setNotice(null);
    const outcome = await purchasePlan(userId, pack);
    setBusy(null);
    if (outcome === 'purchased') await confirm();
    else if (outcome !== 'cancelled') setNotice(outcome);
  }

  async function restore() {
    setBusy('restore');
    setNotice(null);
    const outcome = await restorePurchases(userId);
    setBusy(null);
    if (outcome === 'restored') await confirm();
    else setNotice(outcome === 'failed' ? 'restore-failed' : outcome);
  }

  return { plan, busy, notice, confirming, delayed, buy, restore };
}
