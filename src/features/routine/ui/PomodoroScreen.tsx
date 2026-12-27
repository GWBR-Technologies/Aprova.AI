import { Colors } from '@/constants/theme';
import { useFocusSettings } from '@/hooks/use-focus-settings';
import { estatisticasPomodoro, materiaEmFoco } from '@/mocks/foco';

import { FocusTimer } from './FocusTimer';

export function PomodoroScreen({ preview = false }: { preview?: boolean }) {
  const { settings } = useFocusSettings();

  return (
    <FocusTimer
      title="Pomodoro"
      color={Colors.accent}
      showSettings
      unit="Sessão"
      config={{ focoMin: settings.focoMin, pausaCurtaMin: settings.pausaCurtaMin, pausaLongaMin: settings.pausaLongaMin, sessoes: settings.sessoes }}
      materia={preview ? materiaEmFoco : undefined}
      stats={
        preview
          ? [
              { value: String(estatisticasPomodoro.sessoes), label: 'sessões hoje' },
              { value: estatisticasPomodoro.foco, label: 'foco hoje' },
              { value: estatisticasPomodoro.xp, label: 'ganho hoje', accent: true },
            ]
          : undefined
      }
    />
  );
}
