import { describe, expect, it } from 'vitest';

import { type StudyDay, studyStreak } from './study-streak.ts';

const today = '2026-10-31';
const day = (date: string, over: Partial<StudyDay> = {}): StudyDay => ({ day: date, questions: 0, focusSeconds: 0, mockExams: 0, essays: 0, ...over });
const studied = (...dates: string[]) => dates.map((date) => day(date, { questions: 5 }));

describe('dia de estudo', () => {
  it.each([
    ['4 questões', { questions: 4 }, false],
    ['5 questões', { questions: 5 }, true],
    ['14min59 de foco', { focusSeconds: 899 }, false],
    ['15 minutos de foco', { focusSeconds: 900 }, true],
    ['4 questões e 14 minutos', { questions: 4, focusSeconds: 840 }, false],
    ['um simulado', { mockExams: 1 }, true],
    ['uma redação', { essays: 1 }, true],
  ])('%s', (_, done, expected) => {
    const { today: result, current } = studyStreak([day(today, done)], today);
    expect(result).toEqual({ questions: 0, focusSeconds: 0, ...('questions' in done && { questions: done.questions }), ...('focusSeconds' in done && { focusSeconds: done.focusSeconds }), done: expected });
    expect(current).toBe(expected ? 1 : 0);
  });
});

describe('sequência', () => {
  it('sem atividade, tudo é zero', () => {
    expect(studyStreak([], today)).toEqual({
      current: 0,
      longest: 0,
      today: { questions: 0, focusSeconds: 0, done: false },
      week: ['25', '26', '27', '28', '29', '30', '31'].map((d) => ({ date: `2026-10-${d}`, studied: false })),
    });
  });

  it('hoje sem estudo mantém a sequência que terminou ontem', () => {
    const days = studied('2026-10-29', '2026-10-30');
    expect(studyStreak(days, today)).toMatchObject({ current: 2, longest: 2, today: { done: false } });
    expect(studyStreak([...days, ...studied(today)], today)).toMatchObject({ current: 3, longest: 3 });
  });

  it('sem estudo ontem e hoje, zera e guarda o recorde', () => {
    expect(studyStreak(studied('2026-10-27', '2026-10-28', '2026-10-29'), today)).toMatchObject({ current: 0, longest: 3 });
  });

  it('um dia abaixo do mínimo quebra a sequência', () => {
    const days = [...studied('2026-10-28', '2026-10-29'), day('2026-10-30', { questions: 4 }), ...studied(today)];
    expect(studyStreak(days, today)).toMatchObject({ current: 1, longest: 2 });
  });

  it('atravessa a virada de mês e de ano', () => {
    expect(studyStreak(studied('2026-12-30', '2026-12-31', '2027-01-01'), '2027-01-01')).toMatchObject({ current: 3, longest: 3 });
  });

  it('marca os dias estudados da semana, terminando hoje', () => {
    const { week } = studyStreak(studied('2026-10-24', '2026-10-25', '2026-10-30'), today);
    expect(week.filter((d) => d.studied).map((d) => d.date)).toEqual(['2026-10-25', '2026-10-30']);
    expect(week.at(-1)?.date).toBe(today);
  });
});
