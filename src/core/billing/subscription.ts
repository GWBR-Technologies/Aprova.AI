import { Linking, Platform } from 'react-native';

import type { RefreshEntitlementsPayload } from '@contracts/commands/refresh-entitlements.command';
import type { SubscriptionStore } from '@contracts/queries/get-entitlements.query';

import { newCommand } from '../outbox/commands';
import { enqueueCommand } from '../outbox/instance';

/** Pede ao servidor que leia a assinatura agora; se não chegar, o aviso do RevenueCat cobre. */
export function requestEntitlementsRefresh(userId: string): Promise<void> {
  return enqueueCommand({ userId, route: 'refresh-entitlements', command: newCommand<RefreshEntitlementsPayload>({}) });
}

// Endereços das lojas para ver e cancelar assinaturas. `premium` é o id da assinatura no Google Play.
const MANAGE_URLS: Record<SubscriptionStore, string> = {
  APP_STORE: 'https://apps.apple.com/account/subscriptions',
  PLAY_STORE: 'https://play.google.com/store/account/subscriptions?sku=premium&package=com.gwbrtechnologies.aprovaai',
};

/** A loja onde a assinatura foi feita, que pode não ser a deste aparelho. */
export const manageSubscriptionUrl = (store?: SubscriptionStore) =>
  MANAGE_URLS[store ?? (Platform.OS === 'ios' ? 'APP_STORE' : 'PLAY_STORE')];

export const openSubscriptionManagement = (store?: SubscriptionStore) => Linking.openURL(manageSubscriptionUrl(store));
