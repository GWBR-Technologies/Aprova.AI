import { useReminderSync } from './use-reminder-sync';

/** Não desenha nada: fica na raiz, enquanto houver sessão. */
export function ReminderSync({ userId }: { userId: string }) {
  useReminderSync(userId);
  return null;
}
