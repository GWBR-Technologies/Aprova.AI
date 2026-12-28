import { useRouter } from 'expo-router';

import { EssayThemeListScreen } from '@/features/essay/ui/EssayThemeListScreen';

export default function NewEssayRoute() {
  const router = useRouter();
  return <EssayThemeListScreen onSelect={(themeId) => router.push(`/redacao/tema/${themeId}`)} />;
}
