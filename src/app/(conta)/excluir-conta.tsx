import { useRouter } from 'expo-router';

import { DeleteAccountScreen } from '@/features/account/ui/DeleteAccountScreen';

export default function DeleteAccountRoute() {
  const router = useRouter();
  return <DeleteAccountScreen onClose={() => (router.canGoBack() ? router.back() : router.replace('/perfil'))} />;
}
