import { Colors } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { useFocusSettings } from '@/hooks/use-focus-settings';
import { materiaEmFoco } from '@/mocks/foco';

import { FocusTimer } from './FocusTimer';
import { useStoredPomodoro } from './use-stored-pomodoro';

export function PomodoroScreen({ preview = false }: { preview?: boolean }) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Pomodoro userId={session.userId} preview={preview} />;
}

function Pomodoro({ userId, preview }: { userId: string; preview: boolean }) {
  const { settings } = useFocusSettings();
  useStoredPomodoro(userId);

  return (
    <FocusTimer
      userId={userId}
      method="pomodoro"
      title="Pomodoro"
      color={Colors.accent}
      showSettings
      unit="Sessão"
      units="sessões"
      config={{ focoMin: settings.focoMin, pausaCurtaMin: settings.pausaCurtaMin, pausaLongaMin: settings.pausaLongaMin, sessoes: settings.sessoes }}
      materia={preview ? materiaEmFoco : undefined}
    />
  );
}
