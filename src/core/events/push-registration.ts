import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';

import type { RegisterPushTokenPayload } from '@contracts/commands/register-push-token.command';

import { newCommand } from '@/core/outbox/commands';
import { enqueueCommand } from '@/core/outbox/instance';

import { ensureEssayChannel } from './push-listeners';

let registeredToken: string | undefined;

/** O token do Expo só existe com o `projectId` do EAS em `app.json`; sem ele, não há o que pedir. */
function projectId(): string | undefined {
  const fromExtra = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  return fromExtra ?? Constants.easConfig?.projectId;
}

/** `true` quando ainda vale oferecer o aviso: há como registrar e o sistema ainda pode perguntar. */
export async function canOfferPush(): Promise<boolean> {
  if (!projectId()) return false;
  const permission = await Notifications.getPermissionsAsync();
  return !permission.granted && permission.canAskAgain;
}

/**
 * Registra o aparelho para os avisos. Só abre o pedido de permissão com `ask`, que a tela usa no
 * momento certo (depois de um envio), nunca na abertura do app.
 */
export async function registerDevice(userId: string, { ask }: { ask: boolean }): Promise<boolean> {
  const id = projectId();
  if (!id) return false;
  // No Android o canal precisa existir antes do pedido de permissão e do token.
  await ensureEssayChannel();
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && ask && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return false;

  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id });
  registeredToken = token;
  const payload: RegisterPushTokenPayload = { token };
  await enqueueCommand({ userId, route: 'register-push-token', command: newCommand(payload) });
  return true;
}

/** Token registrado nesta execução, para o logout tirá-lo do servidor. */
export function registeredPushToken(): string | undefined {
  return registeredToken;
}
