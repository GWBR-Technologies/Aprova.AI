import { useLocalSearchParams, useRouter } from 'expo-router';

import { AppText } from '@/components/AppText';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EssayThemeScreen } from '@/features/essay/ui/EssayThemeScreen';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function EssayThemeRoute() {
  const router = useRouter();
  const { themeId } = useLocalSearchParams<{ themeId: string }>();

  // Links profundos abrem só identificadores válidos.
  if (typeof themeId !== 'string' || !UUID.test(themeId)) {
    return (
      <Screen header={<ScreenHeader title="Proposta de redação" />}>
        <AppText>Não encontramos este tema.</AppText>
      </Screen>
    );
  }

  return <EssayThemeScreen themeId={themeId} onPhotograph={() => router.push(`/redacao/foto?themeId=${themeId}`)} />;
}
