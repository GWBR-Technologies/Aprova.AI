import { and, asc, desc, eq, getTableColumns, gte, isNotNull, lte, sql, sum } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';

import type { PerformanceReadStore } from '../../application/ports/performance.port.ts';
import type { Executor } from './database.ts';
import { questionProgress, questionView } from './schema-content.ts';
import { focusDaily } from './schema-study.ts';
import { essayView, mockExamView } from './schema.ts';

import type { EssayResult } from '@contracts/queries/essay-result.ts';
import type { MockExamResult } from '@contracts/queries/get-mock-exam-result.query.ts';

const latest = (asOf: PgColumn) => sql`max(${asOf})`.mapWith(questionProgress.asOf);
const latestOfAll = (asOf: PgColumn) => sql`max(${asOf}) OVER ()`.mapWith(questionProgress.asOf);
const total = sql<number>`(count(*) OVER ())::int`;

export function performanceReadStore(db: Executor): PerformanceReadStore {
  return {
    async accuracy(userId, today) {
      const { area, subject, correct, dueOn, asOf } = getTableColumns(questionProgress);
      return db
        .select({
          area,
          subject,
          answered: sql<number>`count(*)::int`,
          correct: sql<number>`(count(*) FILTER (WHERE ${correct}))::int`,
          reviewDue: sql<number>`(count(*) FILTER (WHERE ${and(lte(dueOn, today), isNotNull(questionView.correctOption))}))::int`,
          asOf: latest(asOf),
        })
        .from(questionProgress)
        .leftJoin(questionView, eq(questionView.id, questionProgress.questionId))
        .where(and(eq(questionProgress.userId, userId), isNotNull(correct)))
        .groupBy(area, subject);
    },

    async mockExams(userId, limit) {
      const { mockExamId: id, result, createdAt, asOf } = getTableColumns(mockExamView);
      return db
        .select({ id, result: sql<MockExamResult>`${result}`, createdAt, count: total, asOf: latestOfAll(asOf) })
        .from(mockExamView)
        .where(and(eq(mockExamView.userId, userId), eq(mockExamView.status, 'completed'), isNotNull(result)))
        .orderBy(desc(createdAt), asc(id))
        .limit(limit);
    },

    async essays(userId, limit) {
      const { essayId: id, result, createdAt, asOf } = getTableColumns(essayView);
      const ranked = db
        .select({
          id,
          result: sql<EssayResult>`${result}`.as('graded'),
          createdAt,
          count: total.as('total'),
          asOf: latestOfAll(asOf).as('latest'),
          position: sql<number>`row_number() OVER (PARTITION BY ${result}->'rubric'->>'id' ORDER BY ${createdAt} DESC, ${id})`.as('position'),
        })
        .from(essayView)
        .where(
          and(
            eq(essayView.userId, userId),
            eq(essayView.status, 'completed'),
            isNotNull(result),
            sql`${result}->>'zeroReason' IS DISTINCT FROM 'TOO_SHORT'`,
          ),
        )
        .as('ranked');
      return db
        .select({ id: ranked.id, result: ranked.result, createdAt: ranked.createdAt, count: ranked.count, asOf: ranked.asOf })
        .from(ranked)
        .where(lte(ranked.position, limit))
        .orderBy(desc(ranked.createdAt), asc(ranked.id));
    },

    async focusSince(userId, day) {
      return db
        .select({ date: focusDaily.day, focusSeconds: sum(focusDaily.focusSeconds).mapWith(Number), sessions: sum(focusDaily.sessions).mapWith(Number), asOf: latest(focusDaily.asOf) })
        .from(focusDaily)
        .where(and(eq(focusDaily.userId, userId), gte(focusDaily.day, day)))
        .groupBy(focusDaily.day)
        .orderBy(asc(focusDaily.day));
    },
  };
}
