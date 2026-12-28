import { useLocalSearchParams, useRouter } from 'expo-router';

import { EssayPhotoScreen } from '@/features/essay/ui/EssayPhotoScreen';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Parâmetros de rota podem vir de link externo: só um UUID é aceito.
const uuidOrUndefined = (value: unknown) => (typeof value === 'string' && UUID.test(value) ? value : undefined);

export default function EssayPhotoRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ themeId?: string; retry?: string }>();

  return (
    <EssayPhotoScreen
      themeId={uuidOrUndefined(params.themeId)}
      retryCommandId={uuidOrUndefined(params.retry)}
      onSubmitted={(essayId) => {
        // Proposta e fotos saem da pilha: voltar da situação da redação leva à lista.
        if (router.canDismiss()) router.dismissAll();
        router.push(`/redacao/${essayId}`);
      }}
      onChooseTheme={() => router.replace('/redacao/nova')}
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/redacao'))}
    />
  );
}
