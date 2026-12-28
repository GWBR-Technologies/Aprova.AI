import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';

import { ensureStudyChannel, STUDY_CHANNEL } from './notifications';

export type NextPhase = 'break' | 'focus';

const texts: Record<NextPhase, { title: string; body: string }> = {
  break: { title: 'Hora da pausa', body: 'Seu tempo de foco terminou.' },
  focus: { title: 'Hora de voltar ao foco', body: 'A pausa terminou.' },
};

// A tela percebe o fim um pouco antes do horário agendado, porque conta segundos inteiros.
const DUE_MARGIN_MS = 1_500;

/**
 * Agenda o aviso do fim da fase e devolve como desistir dele. Desistir só cancela antes do horário:
 * quando a fase acaba sozinha, o aviso tem de tocar mesmo que a tela já tenha passado à seguinte.
 */
export function scheduleTimerAlert(seconds: number, next: NextPhase): () => void {
  if (seconds < 1) return () => undefined;
  const dueAt = Date.now() + seconds * 1000;
  const identifier = `timer:${dueAt}`;
  const scheduled = ensureStudyChannel()
    .then(() =>
      Notifications.scheduleNotificationAsync({
        identifier,
        content: { ...texts[next], data: { local: true }, sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds, channelId: STUDY_CHANNEL },
      }),
    )
    // Sem o aviso, o cronômetro continua valendo na tela.
    .catch(() => undefined);

  return () => {
    if (Date.now() >= dueAt - DUE_MARGIN_MS) return;
    void scheduled.then(() => Notifications.cancelScheduledNotificationAsync(identifier)).catch(() => undefined);
  };
}

// A escolha é do aparelho: o contrato do perfil não tem este ajuste, e a permissão também é por aparelho.
const keyOf = (userId: string) => `timer-alert.${userId}`;

export async function readTimerAlertEnabled(userId: string): Promise<boolean> {
  return (await SecureStore.getItemAsync(keyOf(userId))) === 'on';
}

export async function saveTimerAlertEnabled(userId: string, enabled: boolean): Promise<void> {
  if (enabled) await SecureStore.setItemAsync(keyOf(userId), 'on');
  else await SecureStore.deleteItemAsync(keyOf(userId));
}
