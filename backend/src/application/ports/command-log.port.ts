import type { CommandAccepted, CommandEnvelope } from '@contracts/commands/command-envelope.ts';

export type CommandType = 'AnswerQuestion' | 'RecordRoutineProgress' | 'SubmitEssay' | 'CompleteMockExam' | 'UpdateStudyProfile' | 'SaveStudySchedule' | 'RegisterPushToken' | 'RecordConsent' | 'SubmitFeedback' | 'RefreshEntitlements';

export type CommandClaim = { replayed: true; response: CommandAccepted } | { replayed: false };

export interface CommandLogRepository {
  /**
   * Reivindica (userId, commandId) dentro da transação corrente (§6 do guia). Um reenvio com o
   * mesmo payload devolve a resposta guardada; com payload ou tipo diferente lança CommandIdConflict.
   */
  claim(userId: string, cmd: CommandEnvelope<unknown>, type: CommandType): Promise<CommandClaim>;
  /** Resposta já confirmada para este comando, sem reivindicar nada; null quando ele ainda não foi aceito. */
  find(userId: string, cmd: CommandEnvelope<unknown>, type: CommandType): Promise<CommandAccepted | null>;
  complete(userId: string, commandId: string, response: CommandAccepted): Promise<void>;
  /** Comandos deste tipo aceitos desde então, inclusive o que a transação corrente reivindicou. */
  countSince(userId: string, type: CommandType, since: Date): Promise<number>;
  deleteReceivedBefore(before: Date): Promise<number>;
}
