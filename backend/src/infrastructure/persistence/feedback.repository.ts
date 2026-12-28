import { and, count, desc, eq, gte, lt, sql } from 'drizzle-orm';

import type { FeedbackReader, FeedbackRepository } from '../../application/ports/feedback.port.ts';
import type { Executor } from './database.ts';
import { feedback } from './schema.ts';
import { examPapers, questions } from './schema-content.ts';

import type { TeamFeedbackItem } from '@contracts/queries/get-team-feedback.query.ts';

export function feedbackRepository(db: Executor): FeedbackRepository {
  return {
    async insert({ question, context, ...record }) {
      const rows = await db
        .insert(feedback)
        .values({ ...record, ...context, ...question })
        .onConflictDoNothing()
        .returning({ id: feedback.id });
      return rows.length > 0;
    },

    async countSince(userId, since) {
      const [row] = await db
        .select({ total: count() })
        .from(feedback)
        .where(and(eq(feedback.userId, userId), gte(feedback.receivedAt, since)));
      return row?.total ?? 0;
    },

    async deleteReceivedBefore(before) {
      const { rowCount } = await db.delete(feedback).where(lt(feedback.receivedAt, before));
      return rowCount ?? 0;
    },
  };
}

type Row = {
  feedback: typeof feedback.$inferSelect;
  question: Pick<typeof questions.$inferSelect, 'number' | 'foreignLanguage'> | null;
  paper: Pick<typeof examPapers.$inferSelect, 'exam' | 'year' | 'stage'> | null;
};

function toItem({ feedback: f, question, paper }: Row): TeamFeedbackItem {
  return {
    feedbackId: f.id,
    reason: f.reason,
    message: f.message,
    question:
      f.questionId === null || f.answerKeyVersion === null
        ? null
        : {
            questionId: f.questionId,
            answerKeyVersion: f.answerKeyVersion,
            selectedOption: f.selectedOption,
            location: question && paper ? { ...paper, ...question } : null,
          },
    context: { screen: f.screen, contentRevision: f.contentRevision, appVersion: f.appVersion, platform: f.platform, osVersion: f.osVersion },
    createdAt: f.createdAt.toISOString(),
    receivedAt: f.receivedAt.toISOString(),
  };
}

export function feedbackReader(db: Executor): FeedbackReader {
  return {
    async list({ since, until, reason, questionId, after, limit }) {
      const rows = await db
        .select({
          feedback,
          question: { number: questions.number, foreignLanguage: questions.foreignLanguage },
          paper: { exam: examPapers.exam, year: examPapers.year, stage: examPapers.stage },
        })
        .from(feedback)
        // Pelo acervo de escrita, que ainda tem a questão depois de retirada.
        .leftJoin(questions, eq(questions.id, feedback.questionId))
        .leftJoin(examPapers, eq(examPapers.id, questions.paperId))
        .where(
          and(
            since && gte(feedback.receivedAt, since),
            until && lt(feedback.receivedAt, until),
            reason && eq(feedback.reason, reason),
            questionId === undefined ? undefined : eq(feedback.questionId, questionId),
            after && sql`(${feedback.receivedAt}, ${feedback.id}) < (${after.receivedAt.toISOString()}::timestamptz, ${after.id}::uuid)`,
          ),
        )
        .orderBy(desc(feedback.receivedAt), desc(feedback.id))
        .limit(limit);
      return rows.map(toItem);
    },
  };
}
