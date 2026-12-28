import { Redirect, useLocalSearchParams } from 'expo-router';

import { MockExamResultScreen } from '@/features/mock-exams/ui/MockExamResultScreen';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ResultadoSimuladoRoute() {
  const { mockExamId } = useLocalSearchParams<{ mockExamId: string }>();
  if (typeof mockExamId !== 'string' || !UUID.test(mockExamId)) return <Redirect href="/simulados" />;
  return <MockExamResultScreen mockExamId={mockExamId} />;
}
