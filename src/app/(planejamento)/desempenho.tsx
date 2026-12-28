import { useRouter } from 'expo-router';

import { PerformanceScreen } from '@/features/performance/ui/PerformanceScreen';

export default function DesempenhoRoute() {
  const router = useRouter();
  return (
    <PerformanceScreen
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      onReview={() => router.push('/fila-revisao')}
    />
  );
}
