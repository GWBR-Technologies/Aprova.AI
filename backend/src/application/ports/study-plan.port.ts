import type { UpdateStudyProfilePayload } from '@contracts/commands/update-study-profile.command.ts';
import type { StudyProfileView } from '@contracts/queries/get-study-profile.query.ts';
import type { StudyBlock, Weekday } from '@contracts/queries/get-study-schedule.query.ts';

export type StudyProfileRecord = Omit<StudyProfileView, 'asOf' | 'examHorizonSetAt'> & {
  userId: string;
  version: number;
  examHorizonSetAt: Date | null;
};

export interface StudyProfileRepository {
  /**
   * Cria o perfil ou altera só os campos presentes, numa única instrução; devolve a nova versão.
   * `answeredAt` é o horário da resposta no aparelho e só é guardado junto do prazo da prova.
   */
  merge(userId: string, changes: UpdateStudyProfilePayload, times: { answeredAt: Date; now: Date }): Promise<number>;
  find(userId: string): Promise<StudyProfileRecord | null>;
}

export type StudyScheduleRecord = { userId: string; version: number; weekdays: Weekday[]; blocks: StudyBlock[] };

export interface StudyScheduleRepository {
  /** Troca o cronograma inteiro do aluno; devolve a nova versão. */
  replace(userId: string, schedule: { weekdays: Weekday[]; blocks: StudyBlock[] }, now: Date): Promise<number>;
  find(userId: string): Promise<StudyScheduleRecord | null>;
}
