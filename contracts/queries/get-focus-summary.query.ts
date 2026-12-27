import type { FocusMethod } from '../commands/record-routine-progress.command.ts';

export type FocusTotals = {
  sessions: number; // todas as sessões gravadas
  completedSessions: number; // só as que terminaram
  focusSeconds: number;
  longestFocusSeconds: number; // tempo focado da maior sessão
};

/** Sessões de foco de hoje; sem sessões, os totais vêm zerados. */
export type FocusSummaryView = {
  date: string; // 'AAAA-MM-DD' em America/Sao_Paulo
  total: FocusTotals;
  byMethod: Record<FocusMethod, FocusTotals>;
  asOf: string; // ISO 8601 em UTC
};
