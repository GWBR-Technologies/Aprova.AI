import { useEffect } from 'react';

import { syncStudyReminders } from '@/core/reminders/study-reminders';
import { useNotificationPermission } from '@/core/reminders/use-notification-permission';
import { useStudyProfile } from '@/core/study/profile';

import { useStudySchedule } from '../queries/use-study-schedule.query';

/**
 * Mantém os lembretes do aparelho iguais ao cronograma. Sem o perfil ou o cronograma carregados,
 * por falta de conexão, os lembretes já agendados ficam como estão.
 */
export function useReminderSync(userId: string): void {
  const profile = useStudyProfile(userId).data;
  const enabled = profile ? profile.dailyReminderEnabled === true : undefined;
  const blocks = useStudySchedule(userId, { enabled: enabled === true }).data?.blocks;
  // Quem libera a permissão depois, nos ajustes do aparelho, passa a ter os lembretes na volta.
  const granted = useNotificationPermission().permission?.granted === true;

  useEffect(() => {
    if (enabled === undefined) return;
    if (!enabled) syncStudyReminders([]).catch(() => undefined);
    else if (granted && blocks) syncStudyReminders(blocks).catch(() => undefined);
  }, [enabled, blocks, granted]);
}
