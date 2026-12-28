import * as Notifications from 'expo-notifications';

import type { StudyBlock } from '@contracts/queries/get-study-schedule.query';

import { ensureStudyChannel, STUDY_CHANNEL } from './notifications';

// O iOS guarda no máximo 64 avisos agendados; sobram lugares para os do cronômetro.
export const MAX_REMINDERS = 60;

const PREFIX = 'block:';

export type ReminderSlot = { weekday: number; hour: number; minute: number; titles: string[] };

/** Um aviso por dia e horário, na ordem da semana: blocos no mesmo horário dividem o aviso. */
export function reminderSlots(blocks: StudyBlock[]): ReminderSlot[] {
  const slots = new Map<string, ReminderSlot>();
  for (const block of blocks) {
    const [hour, minute] = block.startTime.split(':').map(Number);
    for (const weekday of block.weekdays) {
      const key = `${weekday}:${block.startTime}`;
      const slot = slots.get(key);
      if (slot) slot.titles.push(block.title);
      else slots.set(key, { weekday, hour, minute, titles: [block.title] });
    }
  }
  return [...slots.values()].sort((a, b) => a.weekday - b.weekday || a.hour - b.hour || a.minute - b.minute);
}

async function replace(blocks: StudyBlock[]): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const { identifier } of scheduled) {
    if (identifier.startsWith(PREFIX)) await Notifications.cancelScheduledNotificationAsync(identifier);
  }
  const slots = reminderSlots(blocks).slice(0, MAX_REMINDERS);
  if (slots.length === 0) return;
  await ensureStudyChannel();
  for (const { weekday, hour, minute, titles } of slots) {
    await Notifications.scheduleNotificationAsync({
      identifier: `${PREFIX}${weekday}:${hour}:${minute}`,
      content: { title: 'Hora de estudar', body: titles.join(', '), data: { local: true }, sound: true },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        // O sistema conta a semana de 1 (domingo) a 7; o contrato, de 0 a 6.
        weekday: weekday + 1,
        hour,
        minute,
        channelId: STUDY_CHANNEL,
      },
    });
  }
}

let queue: Promise<void> = Promise.resolve();

/** Troca os lembretes agendados pelos destes blocos. Uma troca de cada vez, na ordem pedida. */
export function syncStudyReminders(blocks: StudyBlock[]): Promise<void> {
  queue = queue.catch(() => undefined).then(() => replace(blocks));
  return queue;
}
