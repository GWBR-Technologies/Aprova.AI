import { Colors } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';

import { FocusTimer } from './FocusTimer';

export function LongBlocksScreen({ preview = false }: { preview?: boolean }) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;

  return (
    <FocusTimer
      userId={session.userId}
      method="52-17"
      title="Método 52/17"
      color={Colors.primary}
      unit="Bloco"
      units="blocos"
      description="Blocos mais longos de foco, com uma pausa mais generosa depois. Bom para quem entra no ritmo aos poucos."
      config={{ focoMin: 52, pausaCurtaMin: 17, pausaLongaMin: null, sessoes: 3 }}
      materia={preview ? 'Redação' : undefined}
    />
  );
}
