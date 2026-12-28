import { useLocalSearchParams, useRouter } from 'expo-router';

import { AppText } from '@/components/AppText';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EssayStatusScreen } from '@/features/essay/ui/EssayStatusScreen';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function EssayStatusRoute() {
  const router = useRouter();
  const { essayId } = useLocalSearchParams<{ essayId: string }>();

  // Links profundos (aprovaai://redacao/<id>) abrem só identificadores válidos.
  if (typeof essayId !== 'string' || !UUID.test(essayId)) {
    return (
      <Screen header={<ScreenHeader title="Sua redação" />}>
        <AppText>Não encontramos esta redação.</AppText>
      </Screen>
    );
  }

  return (
    <EssayStatusScreen
      essayId={essayId}
      onReview={(commandId) => router.replace(`/redacao/foto?retry=${commandId}`)}
      onRetake={(themeId) => router.replace(themeId ? `/redacao/foto?themeId=${themeId}` : '/redacao/nova')}
      onNewEssay={() => router.replace('/redacao/nova')}
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/redacao'))}
    />
  );
}
