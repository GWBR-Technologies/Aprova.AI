import { useLocalSearchParams, useRouter } from 'expo-router';

import type { ExamId, StudyArea } from '@contracts/queries/get-study-profile.query';

import { StudyAreaLabels } from '@/constants/study-areas';
import { Vestibulares } from '@/constants/theme';
import { PracticeScreen } from '@/features/questions/ui/PracticeScreen';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Parâmetros de rota podem vir de link externo: valor fora das listas é ignorado.
const isExam = (value: unknown): value is ExamId => typeof value === 'string' && Object.hasOwn(Vestibulares, value);
const isArea = (value: unknown): value is StudyArea => typeof value === 'string' && Object.hasOwn(StudyAreaLabels, value);

export default function TreinoRoute() {
  const router = useRouter();
  const { exam, area, topicId, review, start } = useLocalSearchParams<{
    exam?: string;
    area?: string;
    topicId?: string;
    review?: string;
    start?: string;
  }>();
  const uuid = (value: string | undefined) => (typeof value === 'string' && UUID.test(value) ? value : undefined);

  return (
    <PracticeScreen
      exam={isExam(exam) ? exam : 'enem'}
      area={isArea(area) ? area : undefined}
      topicId={uuid(topicId)}
      review={review === '1' ? { startId: uuid(start) } : undefined}
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/estudo'))}
    />
  );
}
