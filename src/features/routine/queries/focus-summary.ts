import type { RecordRoutineProgressPayload } from '@contracts/commands/record-routine-progress.command';
import type { FocusSummaryView, FocusTotals } from '@contracts/queries/get-focus-summary.query';

// America/Sao_Paulo é UTC-3 o ano todo desde o fim do horário de verão (2019). A conta só serve para
// mostrar na hora a sessão recém-gravada; o dia oficial é o do servidor.
const SAO_PAULO_OFFSET_MS = -3 * 60 * 60_000;

function sessionDay(startedAt: string): string {
  return new Date(Date.parse(startedAt) + SAO_PAULO_OFFSET_MS).toISOString().slice(0, 10);
}

function add(totals: FocusTotals, session: RecordRoutineProgressPayload): FocusTotals {
  return {
    sessions: totals.sessions + 1,
    completedSessions: totals.completedSessions + (session.completed ? 1 : 0),
    focusSeconds: totals.focusSeconds + session.focusSeconds,
    longestFocusSeconds: Math.max(totals.longestFocusSeconds, session.focusSeconds),
  };
}

/** Soma ao resumo uma sessão que o servidor ainda não contou; a de outro dia é ignorada. */
export function addSession(view: FocusSummaryView, session: RecordRoutineProgressPayload): FocusSummaryView {
  if (sessionDay(session.startedAt) !== view.date) return view;
  return {
    ...view,
    total: add(view.total, session),
    byMethod: { ...view.byMethod, [session.method]: add(view.byMethod[session.method], session) },
  };
}

/** `41min` ou `1h15`. */
export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h${String(minutes % 60).padStart(2, '0')}` : `${minutes}min`;
}
