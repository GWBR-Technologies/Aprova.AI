import { useRouter } from 'expo-router';

import { ReviewQueueScreen } from '@/features/questions/ui/ReviewQueueScreen';

export default function FilaRevisaoRoute() {
  const router = useRouter();
  return (
    <ReviewQueueScreen
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/estudo'))}
      onReview={({ startId, area }) =>
        router.push(`/treino?review=1${startId ? `&start=${startId}` : ''}${area ? `&area=${area}` : ''}`)
      }
    />
  );
}
