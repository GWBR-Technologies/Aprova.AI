import { useLocalSearchParams, useRouter } from 'expo-router';

import { readFeedbackParams } from '@/constants/feedback';
import { FeedbackScreen } from '@/features/feedback/ui/FeedbackScreen';

export default function RelatarRoute() {
  const router = useRouter();
  const { screen, question } = readFeedbackParams(useLocalSearchParams<{ from?: string; questionId?: string; version?: string; selected?: string }>());

  return (
    <FeedbackScreen
      screen={screen}
      question={question}
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
