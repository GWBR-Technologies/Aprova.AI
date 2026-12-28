import { useRouter } from 'expo-router';

import { Button } from './Button';
import { Flag } from './icons';
import { feedbackHref, type ReportedQuestion } from '@/constants/feedback';

export type ReportProblemButtonProps = {
  /** De que tela o aluno veio; segue junto no relato. */
  from: Parameters<typeof feedbackHref>[0];
  question: ReportedQuestion;
};

export function ReportProblemButton({ from, question }: ReportProblemButtonProps) {
  const router = useRouter();
  return <Button label="Relatar um problema" variant="tonal" icon={Flag} onPress={() => router.push(feedbackHref(from, question))} />;
}
