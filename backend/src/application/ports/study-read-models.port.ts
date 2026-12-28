import type { FocusMethod } from '@contracts/commands/record-routine-progress.command.ts';
import type { FocusTotals } from '@contracts/queries/get-focus-summary.query.ts';
import type { StudyProfileRecord, StudyScheduleRecord } from './study-plan.port.ts';

export type StudyProfileViewRow = Omit<StudyProfileRecord, 'version'> & { aggregateVersion: number; asOf: Date };
export type StudyScheduleViewRow = Omit<StudyScheduleRecord, 'version'> & { aggregateVersion: number; asOf: Date };
export type FocusDailyRow = FocusTotals & { method: FocusMethod; asOf: Date };

export type FocusIncrement = {
  userId: string;
  day: string; // 'AAAA-MM-DD' em America/Sao_Paulo
  method: FocusMethod;
  focusSeconds: number;
  completed: boolean;
};

export interface StudyReadModelWriter {
  /** Só aplica quando a versão do agregado é maior que a já projetada. */
  upsertProfileView(row: Omit<StudyProfileViewRow, 'asOf'>): Promise<boolean>;
  upsertScheduleView(row: Omit<StudyScheduleViewRow, 'asOf'>): Promise<boolean>;
  /** Acumulador: quem chama garante que cada sessão é somada uma única vez. */
  addFocusSession(increment: FocusIncrement): Promise<void>;
}

/** Leitura do read store; toda leitura é filtrada pelo dono do dado. */
export interface StudyReadStore {
  profile(userId: string): Promise<StudyProfileViewRow | null>;
  schedule(userId: string): Promise<StudyScheduleViewRow | null>;
  /** Uma linha por método com sessão no dia. */
  focusDay(userId: string, day: string): Promise<FocusDailyRow[]>;
}
