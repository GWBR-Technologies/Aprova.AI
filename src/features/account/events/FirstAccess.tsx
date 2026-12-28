import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { markOnboardingOffered, wasOnboardingOffered } from '@/core/storage/first-access';
import { useStudyProfile } from '@/core/study/profile';

/** No primeiro acesso, a conta que ainda não escolheu o vestibular vai para o questionário. */
export function FirstAccess({ userId }: { userId: string }) {
  const router = useRouter();
  const { data } = useStudyProfile(userId);
  // Sem o perfil (primeira entrada sem conexão), nada abre: não dá para saber se a conta é nova.
  const needsChoice = data !== undefined && data.targetExam === null;

  useEffect(() => {
    if (!needsChoice) return;
    let cancelled = false;
    void (async () => {
      if ((await wasOnboardingOffered(userId)) || cancelled) return;
      router.push('/onboarding');
      await markOnboardingOffered(userId);
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [needsChoice, userId, router]);

  return null;
}
