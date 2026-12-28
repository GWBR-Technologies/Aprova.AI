import { useRouter } from 'expo-router';

import { EssayListScreen } from '@/features/essay/ui/EssayListScreen';

export default function EssaysRoute() {
  const router = useRouter();
  return (
    <EssayListScreen
      preview={__DEV__}
      onNewEssay={() => router.push('/redacao/nova')}
      onOpenEssay={(essayId) => router.push(`/redacao/${essayId}`)}
      onOpenResultPreview={() => router.push('/redacao-resultado')}
    />
  );
}
