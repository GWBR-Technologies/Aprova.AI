import { Colors } from '@/constants/theme';
import { estatisticas5217 } from '@/mocks/foco';

import { FocusTimer } from './FocusTimer';

export function LongBlocksScreen({ preview = false }: { preview?: boolean }) {
  return (
    <FocusTimer
      title="Método 52/17"
      color={Colors.primary}
      unit="Bloco"
      description="Blocos mais longos de foco, com uma pausa mais generosa depois. Bom para quem entra no ritmo aos poucos."
      config={{ focoMin: 52, pausaCurtaMin: 17, pausaLongaMin: null, sessoes: 3 }}
      materia={preview ? 'Redação' : undefined}
      stats={
        preview
          ? [
              { value: String(estatisticas5217.blocos), label: 'bloco hoje' },
              { value: estatisticas5217.foco, label: 'foco hoje' },
              { value: estatisticas5217.xp, label: 'ganho hoje', accent: true },
            ]
          : undefined
      }
    />
  );
}
