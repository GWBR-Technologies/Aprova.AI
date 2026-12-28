import { useRouter } from 'expo-router';

import { AiConsentScreen } from '@/features/account/ui/AiConsentScreen';

export default function AiConsentRoute() {
  const router = useRouter();
  return <AiConsentScreen onClose={() => (router.canGoBack() ? router.back() : router.replace('/perfil'))} />;
}
