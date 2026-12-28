import type { StudyReadStore } from '../ports/study-read-models.port.ts';

import type { FocusSummaryView, FocusTotals } from '@contracts/queries/get-focus-summary.query.ts';

/** `dayOf` vem da composição, porque consultas não importam o domínio. */
type Deps = { reads: StudyReadStore; now: () => Date; dayOf: (at: Date) => string };

const zero: FocusTotals = { sessions: 0, completedSessions: 0, focusSeconds: 0, longestFocusSeconds: 0 };

const add = (a: FocusTotals, b: FocusTotals): FocusTotals => ({
  sessions: a.sessions + b.sessions,
  completedSessions: a.completedSessions + b.completedSessions,
  focusSeconds: a.focusSeconds + b.focusSeconds,
  longestFocusSeconds: Math.max(a.longestFocusSeconds, b.longestFocusSeconds),
});

export function makeGetFocusSummaryHandler(deps: Deps) {
  return async (userId: string): Promise<FocusSummaryView> => {
    const now = deps.now();
    const date = deps.dayOf(now);
    const rows = await deps.reads.focusDay(userId, date);
    const byMethod: FocusSummaryView['byMethod'] = { pomodoro: zero, '52-17': zero, flowtime: zero };
    // add() também descarta as colunas que não fazem parte do contrato.
    for (const row of rows) byMethod[row.method] = add(zero, row);
    const asOf = rows.reduce((latest, r) => (r.asOf > latest ? r.asOf : latest), rows[0]?.asOf ?? now);
    return { date, total: rows.reduce<FocusTotals>(add, zero), byMethod, asOf: asOf.toISOString() };
  };
}
