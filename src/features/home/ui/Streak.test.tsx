import { render, screen } from '@testing-library/react-native';

import type { StudyStreakView } from '@contracts/queries/get-study-streak.query';

import { useStudyStreak } from '@/core/study/streak';
import { useIsOnline } from '@/hooks/use-is-online';

import { Streak } from './Streak';

const mockInvalidate = jest.fn();

jest.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: mockInvalidate }) }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return { useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'u1' }) }));
jest.mock('@/core/study/streak', () => ({ streakKey: (userId: string) => ['study-streak', userId], useStudyStreak: jest.fn() }));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: jest.fn() }));

const view: StudyStreakView = {
  current: 1,
  longest: 4,
  today: { questions: 0, focusSeconds: 0, done: false },
  week: ['22', '23', '24', '25', '26', '27', '28'].map((day) => ({ date: `2026-12-${day}`, studied: day === '27' })),
  asOf: '2026-12-28T13:00:00Z',
};
const answer = (result: { data?: StudyStreakView; isError?: boolean }) =>
  jest.mocked(useStudyStreak).mockReturnValue({ isError: false, ...result } as ReturnType<typeof useStudyStreak>);

describe('Streak', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useIsOnline).mockReturnValue(true);
  });

  it('mostra os dias seguidos e os 7 dias que terminam hoje, e reconta ao voltar para o Início', async () => {
    answer({ data: view });

    await render(<Streak />);

    expect(screen.getByText('1 dia seguido')).toBeOnTheScreen();
    expect(screen.getByText('Estude hoje para manter a sequência')).toBeOnTheScreen();
    // 27/12/2026 é domingo; 28, segunda e hoje.
    expect(screen.getByLabelText('D, estudou')).toBeOnTheScreen();
    expect(screen.getByLabelText('S, hoje')).toBeOnTheScreen();
    expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ['study-streak', 'u1'] });
  });

  it('sem sequência, explica o que conta um dia', async () => {
    answer({ data: { ...view, current: 0 } });

    await render(<Streak />);

    expect(screen.getByText('Comece sua sequência')).toBeOnTheScreen();
    expect(screen.getByText(/5 questões, 15 min de foco/)).toBeOnTheScreen();
  });

  it('sem cópia no aparelho e sem conexão, avisa em vez de mostrar um número', async () => {
    jest.mocked(useIsOnline).mockReturnValue(false);
    answer({ isError: true });

    await render(<Streak />);

    expect(screen.getByText('A sua sequência aparece com internet.')).toBeOnTheScreen();
    expect(screen.queryByText(/seguid|Comece sua/)).not.toBeOnTheScreen();
  });
});
