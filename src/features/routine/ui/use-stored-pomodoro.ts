import { useEffect } from 'react';

import { useStudyProfile } from '@/core/study/profile';
import { useFocusSettings } from '@/hooks/use-focus-settings';

/** Traz para o cronômetro os tempos guardados no perfil, sem passar por cima do que o aluno mexeu. */
export function useStoredPomodoro(userId: string) {
  const stored = useStudyProfile(userId).data?.pomodoro;
  const { hydrate } = useFocusSettings();

  useEffect(() => {
    if (!stored) return;
    hydrate({
      focoMin: stored.focusMinutes,
      pausaCurtaMin: stored.shortBreakMinutes,
      pausaLongaMin: stored.longBreakMinutes,
      sessoes: stored.sessionsUntilLongBreak,
      som: stored.soundEnabled,
    });
  }, [stored, hydrate]);
}
