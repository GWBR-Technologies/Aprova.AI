import { useEffect, useRef } from 'react';

import { scheduleTimerAlert, type NextPhase } from '@/core/reminders/timer-alert';
import { useTimerAlertPreference } from '@/core/reminders/use-timer-alert';

type Phase = { running: boolean; remaining: number; phaseId: string; next: NextPhase };

/** Enquanto a fase corre, deixa agendado o aviso do fim dela, para quem ligou os avisos. */
export function usePhaseAlert(userId: string, { running, remaining, phaseId, next }: Phase): void {
  const { enabled } = useTimerAlertPreference(userId);
  // O tempo restante muda a cada segundo; o aviso só é refeito quando a fase começa ou retoma.
  const left = useRef(remaining);

  useEffect(() => {
    left.current = remaining;
  }, [remaining]);

  useEffect(() => {
    if (!running || !enabled) return;
    return scheduleTimerAlert(left.current, next);
  }, [running, enabled, phaseId, next]);
}
