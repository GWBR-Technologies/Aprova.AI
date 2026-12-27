import { and, eq, sql } from 'drizzle-orm';

import type { StudyReadModelWriter, StudyReadStore } from '../../application/ports/study-read-models.port.ts';
import type { Executor } from './database.ts';
import { focusDaily, studyProfileView, studyScheduleView } from './schema-study.ts';

export function studyReadModelWriter(db: Executor): StudyReadModelWriter {
  return {
    async upsertProfileView({ userId, scoreGoals, ...fields }) {
      const values = {
        ...fields,
        scoreGoalEnem: scoreGoals.enem,
        scoreGoalFuvest: scoreGoals.fuvest,
        scoreGoalUnicamp: scoreGoals.unicamp,
        asOf: sql`now()`,
      };
      const applied = await db
        .insert(studyProfileView)
        .values({ userId, ...values })
        .onConflictDoUpdate({
          target: studyProfileView.userId,
          set: values,
          setWhere: sql`${studyProfileView.aggregateVersion} < excluded.aggregate_version`,
        })
        .returning({ userId: studyProfileView.userId });
      return applied.length > 0;
    },

    async upsertScheduleView({ userId, ...fields }) {
      const values = { ...fields, asOf: sql`now()` };
      const applied = await db
        .insert(studyScheduleView)
        .values({ userId, ...values })
        .onConflictDoUpdate({
          target: studyScheduleView.userId,
          set: values,
          setWhere: sql`${studyScheduleView.aggregateVersion} < excluded.aggregate_version`,
        })
        .returning({ userId: studyScheduleView.userId });
      return applied.length > 0;
    },

    async addFocusSession({ userId, day, method, focusSeconds, completed }) {
      const completedSessions = completed ? 1 : 0;
      await db
        .insert(focusDaily)
        .values({ userId, day, method, sessions: 1, completedSessions, focusSeconds, longestFocusSeconds: focusSeconds, asOf: sql`now()` })
        .onConflictDoUpdate({
          target: [focusDaily.userId, focusDaily.day, focusDaily.method],
          set: {
            sessions: sql`${focusDaily.sessions} + 1`,
            completedSessions: sql`${focusDaily.completedSessions} + excluded.completed_sessions`,
            focusSeconds: sql`${focusDaily.focusSeconds} + excluded.focus_seconds`,
            longestFocusSeconds: sql`greatest(${focusDaily.longestFocusSeconds}, excluded.longest_focus_seconds)`,
            asOf: sql`now()`,
          },
        });
    },
  };
}

export function studyReadStore(db: Executor): StudyReadStore {
  return {
    async profile(userId) {
      const [row] = await db.select().from(studyProfileView).where(eq(studyProfileView.userId, userId));
      if (!row) return null;
      const { scoreGoalEnem, scoreGoalFuvest, scoreGoalUnicamp, ...fields } = row;
      return { ...fields, scoreGoals: { enem: scoreGoalEnem, fuvest: scoreGoalFuvest, unicamp: scoreGoalUnicamp } };
    },

    async schedule(userId) {
      const [row] = await db.select().from(studyScheduleView).where(eq(studyScheduleView.userId, userId));
      return row ?? null;
    },

    async focusDay(userId, day) {
      return db
        .select({
          method: focusDaily.method,
          sessions: focusDaily.sessions,
          completedSessions: focusDaily.completedSessions,
          focusSeconds: focusDaily.focusSeconds,
          longestFocusSeconds: focusDaily.longestFocusSeconds,
          asOf: focusDaily.asOf,
        })
        .from(focusDaily)
        .where(and(eq(focusDaily.userId, userId), eq(focusDaily.day, day)));
    },
  };
}
