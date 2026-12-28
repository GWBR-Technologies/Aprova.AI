// Avisos criados no próprio aparelho. Nada aqui passa pelo servidor nem pelo push.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const STUDY_CHANNEL = 'study';

/** No Android o canal precisa existir antes do pedido de permissão e do agendamento. */
export async function ensureStudyChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(STUDY_CHANNEL, {
    name: 'Lembretes de estudo',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

/** Só é chamado quando o aluno ativa um aviso, nunca na abertura do app. */
export async function askNotificationPermission(): Promise<boolean> {
  await ensureStudyChannel();
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
  return permission.granted;
}

/** Na saída da conta: nenhum aviso de um aluno pode tocar para o próximo. */
export async function cancelLocalNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}
