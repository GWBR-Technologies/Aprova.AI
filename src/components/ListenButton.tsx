import { Button } from './Button';
import { Pause, Volume2 } from './icons';

export type ListenButtonProps = { speaking: boolean; onPress: () => void; label: string };

// O estado visual vem de `useReadAloud`.
export function ListenButton({ speaking, onPress, label }: ListenButtonProps) {
  return (
    <Button
      size="sm"
      variant="tonal"
      icon={speaking ? Pause : Volume2}
      label={speaking ? 'Pausar' : 'Ouvir'}
      accessibilityLabel={speaking ? `Pausar leitura: ${label}` : `Ouvir ${label}`}
      onPress={onPress}
    />
  );
}
