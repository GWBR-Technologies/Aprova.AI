import type { SubmitFeedbackPayload } from '@contracts/commands/submit-feedback.command.ts';
import type { TeamFeedbackItem, TeamFeedbackRequest } from '@contracts/queries/get-team-feedback.query.ts';

export type FeedbackRecord = SubmitFeedbackPayload & { id: string; userId: string; createdAt: Date; receivedAt: Date };

/** Posição de um relato na lista, do mais recente para o mais antigo. */
export type FeedbackCursor = { receivedAt: Date; id: string };

export type FeedbackFilter = Pick<TeamFeedbackRequest, 'reason' | 'questionId'> & {
  since?: Date; // inclusive
  until?: Date; // exclusive
  after?: FeedbackCursor;
  limit: number;
};

export interface FeedbackRepository {
  /** false quando o id já existe. */
  insert(feedback: FeedbackRecord): Promise<boolean>;
  countSince(userId: string, since: Date): Promise<number>;
  deleteReceivedBefore(before: Date): Promise<number>;
}

export interface FeedbackReader {
  /** Do recebido mais recente para o mais antigo, sem dizer quem é o aluno. */
  list(filter: FeedbackFilter): Promise<TeamFeedbackItem[]>;
}
