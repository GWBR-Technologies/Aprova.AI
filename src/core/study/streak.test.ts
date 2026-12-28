import type { StudyStreakView } from '@contracts/queries/get-study-streak.query';

import { apiGet } from '@/core/api/http';
import { pendingCommands } from '@/core/outbox/commands';
import { fetchWithCopy } from '@/core/storage/view-copy';

import { readProgress } from './progress';
import { fetchStudyStreak, mergeStreak, type LocalActivity } from './streak';

jest.mock('@/core/api/http', () => ({ apiGet: jest.fn() }));
jest.mock('@/core/outbox/commands', () => ({ pendingCommands: jest.fn() }));
jest.mock('@/core/storage/view-copy', () => ({ deviceCopyOptions: {}, fetchWithCopy: jest.fn() }));
jest.mock('./progress', () => ({ readProgress: jest.fn() }));

// 28/12/2026, 12h em São Paulo.
const NOON = Date.parse('2026-12-28T15:00:00Z');
const week = (studied: string[]) =>
  ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'].map((date) => ({
    date,
    studied: studied.includes(date),
  }));
const view: StudyStreakView = {
  current: 3,
  longest: 5,
  today: { questions: 3, focusSeconds: 0, done: false },
  week: week(['2026-12-25', '2026-12-26', '2026-12-27']),
  asOf: '2026-12-28T13:00:00Z',
};
const none: LocalActivity = { answers: [], focus: [], essays: [] };
const answersAt = (iso: string, ids: string[]) => ids.map((questionId) => ({ questionId, answeredAt: iso }));

describe('mergeStreak', () => {
  it('sem nada novo no aparelho, mostra o que o servidor disse', () => {
    expect(mergeStreak(view, none, NOON)).toEqual(view);
  });

  it('soma as respostas do aparelho até o dia contar', () => {
    const one = mergeStreak(view, { ...none, answers: answersAt('2026-12-28T14:00:00Z', ['a']) }, NOON);
    expect(one).toMatchObject({ current: 3, today: { questions: 4, done: false } });

    const two = mergeStreak(view, { ...none, answers: answersAt('2026-12-28T14:00:00Z', ['a', 'b', 'b']) }, NOON);
    expect(two).toMatchObject({ current: 4, today: { questions: 5, done: true } });
    expect(two.week.at(-1)).toEqual({ date: '2026-12-28', studied: true });
  });

  it('não soma de novo o que o servidor já contou, mas soma o que ainda está na fila', () => {
    const before = answersAt('2026-12-28T12:00:00Z', ['a', 'b']);
    expect(mergeStreak(view, { ...none, answers: before }, NOON).today.questions).toBe(3);
    const unsent = before.map((answer) => ({ ...answer, unsent: true }));
    expect(mergeStreak(view, { ...none, answers: unsent }, NOON).today.done).toBe(true);
  });

  it('conta o foco no dia em que a sessão terminou e a redação no dia do envio', () => {
    const focus = [{ endedAt: Date.parse('2026-12-28T14:00:00Z'), seconds: 15 * 60 }];
    expect(mergeStreak(view, { ...none, focus }, NOON).current).toBe(4);
    expect(mergeStreak(view, { ...none, essays: ['2026-12-28T14:00:00Z'] }, NOON).current).toBe(4);
  });

  it('dias depois da última cópia, emenda o que foi feito sem conexão', () => {
    const later = Date.parse('2026-12-30T15:00:00Z');
    const answers = [
      ...answersAt('2026-12-28T16:00:00Z', ['a', 'b']),
      ...answersAt('2026-12-29T16:00:00Z', ['c', 'd', 'e', 'f', 'g']),
    ];

    const merged = mergeStreak(view, { ...none, answers }, later);

    // Dia 28 fechou com duas respostas, 29 com cinco; hoje, dia 30, ainda não quebrou.
    expect(merged).toMatchObject({ current: 5, longest: 5, today: { questions: 0, done: false } });
    expect(merged.week.map((day) => day.date).at(-1)).toBe('2026-12-30');
    expect(merged.week.map((day) => day.studied)).toEqual([false, true, true, true, true, true, false]);
  });

  it('um dia inteiro sem estudo zera a sequência, mas não o recorde', () => {
    const later = Date.parse('2026-12-30T15:00:00Z');
    expect(mergeStreak(view, none, later)).toMatchObject({ current: 0, longest: 5 });
  });

  it('o dia vira à meia-noite de São Paulo, não à meia-noite UTC', () => {
    const lateEvening = Date.parse('2026-12-29T02:30:00Z');
    const answers = answersAt('2026-12-29T02:00:00Z', ['a', 'b']);
    expect(mergeStreak(view, { ...none, answers }, lateEvening)).toMatchObject({ current: 4, today: { questions: 5 } });
  });
});

describe('fetchStudyStreak', () => {
  it('lê pela cópia do aparelho e junta só o que ainda não saiu', async () => {
    jest.useFakeTimers({ now: NOON });
    jest.mocked(fetchWithCopy).mockImplementation(async (_userId, _name, read) => read());
    jest.mocked(apiGet).mockResolvedValue(view);
    jest.mocked(readProgress).mockResolvedValue([]);
    const session = { startedAt: '2026-12-28T13:30:00Z', focusSeconds: 900, breakSeconds: 300 };
    jest
      .mocked(pendingCommands)
      .mockImplementation(async (_userId, route) =>
        route === 'record-routine-progress' ? [{ commandId: 'c', issuedAt: '2026-12-28T13:50:00Z', payload: session }] : [],
      );

    await expect(fetchStudyStreak('u1')).resolves.toMatchObject({ current: 4, today: { focusSeconds: 900, done: true } });

    expect(apiGet).toHaveBeenCalledWith('/v1/me/study-streak');
    for (const route of ['answer-question', 'record-routine-progress', 'submit-essay']) {
      expect(pendingCommands).toHaveBeenCalledWith('u1', route, ['queued-locally']);
    }
    jest.useRealTimers();
  });
});
