import { Redirect, useLocalSearchParams } from 'expo-router';

import { MockExamStartScreen } from '@/features/mock-exams/ui/MockExamStartScreen';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function SimuladoRoute() {
  const { paperId } = useLocalSearchParams<{ paperId: string }>();
  // O valor entra no caminho de uma consulta: só um UUID é aceito.
  if (typeof paperId !== 'string' || !UUID.test(paperId)) return <Redirect href="/simulados" />;
  return <MockExamStartScreen paperId={paperId} />;
}
