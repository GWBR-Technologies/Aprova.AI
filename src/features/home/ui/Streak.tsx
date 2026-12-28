import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { OfflineNotice } from '@/components/OfflineNotice';
import { useSessionState } from '@/core/api/use-session';
import { streakKey, useStudyStreak } from '@/core/study/streak';
import { useIsOnline } from '@/hooks/use-is-online';

import { StreakCard } from './StreakCard';

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function hintFor(current: number, doneToday: boolean) {
  if (doneToday) return 'Hoje já conta. Volte amanhã.';
  if (current > 0) return 'Estude hoje para manter a sequência';
  return 'Conta o dia: 5 questões, 15 min de foco, um simulado ou uma redação';
}

/** A sequência real de dias: a do servidor, somada ao que o aparelho ainda não enviou. */
export function Streak() {
  const session = useSessionState();
  return session.status === 'signedIn' ? <StudentStreak userId={session.userId} /> : null;
}

function StudentStreak({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const { data, isError } = useStudyStreak(userId);
  const online = useIsOnline();

  // O Início continua montado enquanto o aluno estuda: ao voltar, conta de novo.
  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries({ queryKey: streakKey(userId) });
    }, [queryClient, userId]),
  );

  if (!data) {
    if (!isError) return null;
    return <OfflineNotice message={online ? 'Não foi possível carregar a sua sequência.' : 'A sua sequência aparece com internet.'} />;
  }

  return (
    <StreakCard
      title={data.current === 0 ? 'Comece sua sequência' : data.current === 1 ? '1 dia seguido' : `${data.current} dias seguidos`}
      hint={hintFor(data.current, data.today.done)}
      days={data.week.map(({ date, studied }, index) => ({
        key: date,
        label: WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()],
        studied,
        today: index === data.week.length - 1,
      }))}
    />
  );
}
