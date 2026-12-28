import type { FocusSummaryView, FocusTotals } from '@contracts/queries/get-focus-summary.query';

import { addSession, formatDuration } from './focus-summary';

const zero: FocusTotals = { sessions: 0, completedSessions: 0, focusSeconds: 0, longestFocusSeconds: 0 };
const view: FocusSummaryView = {
  date: '2026-10-31',
  total: zero,
  byMethod: { pomodoro: zero, '52-17': zero, flowtime: zero },
  asOf: '2026-10-31T15:00:00Z',
};
const session = { method: 'flowtime', focusSeconds: 600, breakSeconds: 0, completed: false } as const;

describe('addSession', () => {
  it('soma ao total e ao método, no dia de São Paulo', () => {
    // 02:30 UTC do dia 01 ainda é 23:30 do dia 31 em São Paulo.
    const next = addSession(view, { ...session, startedAt: '2026-11-01T02:30:00.000Z' });

    expect(next.total).toEqual({ sessions: 1, completedSessions: 0, focusSeconds: 600, longestFocusSeconds: 600 });
    expect(next.byMethod.flowtime).toEqual(next.total);
    expect(next.byMethod.pomodoro).toEqual(zero);
  });

  it('ignora a sessão de outro dia', () => {
    expect(addSession(view, { ...session, startedAt: '2026-10-30T15:00:00.000Z' })).toBe(view);
  });
});

describe('formatDuration', () => {
  it.each([
    [0, '0min'],
    [59, '0min'],
    [2460, '41min'],
    [4500, '1h15'],
    [3600, '1h00'],
  ])('%i segundos é %s', (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
  });
});
