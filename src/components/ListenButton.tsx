import { Button } from './Button';
import { Square, Volume2 } from './icons';

export type ListenButtonProps = { speaking: boolean; onPress: () => void; label: string };

// O estado visual vem de `useReadAloud`.
export function ListenButton({ speaking, onPress, label }: ListenButtonProps) {
  return (
    <Button
      size="sm"
      variant="tonal"
      icon={speaking ? Square : Volume2}
      label={speaking ? 'Parar' : 'Ouvir'}
      accessibilityLabel={speaking ? `Parar leitura: ${label}` : `Ouvir ${label}`}
      onPress={onPress}
    />
  );
}
