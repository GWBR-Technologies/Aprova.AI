import { and, asc, eq, sql } from 'drizzle-orm';

import type { StudyActivity, StudyDayReadStore, StudyDayWriter, StudyFact } from '../../application/ports/study-day.port.ts';
import type { StudyDay } from '../../domain/study/study-streak.ts';
import type { Executor } from './database.ts';
import { users } from './schema-base.ts';
import { practiceAnswers } from './schema-content.ts';
import { focusSessions, studyDaily } from './schema-study.ts';
import { essays, mockExams } from './schema.ts';

// O Postgres aceita no máximo 65.535 parâmetros por comando, e cada linha usa 6.
const INSERT_BATCH = 1_000;

const kind = (value: StudyFact['kind']) => sql.raw(`'${value}'::text`);

/**
 * Tudo o que conta para um dia de estudo, com a hora do aparelho limitada à do recebimento. O filtro por
 * aluno ou por fato, de fora, chega a cada tabela. Uma linha por questão, no simulado; todo em branco, uma só.
 */
const facts = sql`(
  SELECT "kind", "id", "user_id", ("at" AT TIME ZONE 'America/Sao_Paulo')::date AS "day", "question_id", "focus_seconds" FROM (
    SELECT ${kind('practice-answer')} AS "kind", ${practiceAnswers.id} AS "id", ${practiceAnswers.userId} AS "user_id",
      ${practiceAnswers.answeredAt} AS "at", ${practiceAnswers.questionId} AS "question_id", 0 AS "focus_seconds"
    FROM ${practiceAnswers}
    UNION ALL
    SELECT ${kind('mock-exam')}, ${mockExams.id}, ${mockExams.userId},
      least((${mockExams.payload}->>'finishedAt')::timestamptz, ${mockExams.createdAt}), ("answer"->>'questionId')::uuid, 0
    FROM ${mockExams} LEFT JOIN LATERAL jsonb_array_elements(${mockExams.payload}->'answers') AS "answer" ON "answer"->>'selectedOption' IS NOT NULL
    WHERE ${mockExams.status} = 'completed'
    UNION ALL
    SELECT ${kind('focus-session')}, ${focusSessions.id}, ${focusSessions.userId},
      least(${focusSessions.startedAt} + make_interval(secs => ${focusSessions.focusSeconds} + ${focusSessions.breakSeconds}), ${focusSessions.recordedAt}),
      NULL, ${focusSessions.focusSeconds}
    FROM ${focusSessions}
    UNION ALL
    SELECT ${kind('essay')}, ${essays.id}, ${essays.userId}, coalesce(${essays.submittedAt}, ${essays.createdAt}), NULL, 0
    FROM ${essays}
  ) AS "activity"
) AS "fact"`;

export function studyActivity(db: Executor): StudyActivity {
  return {
    async lock(userId) {
      await db.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`study_daily:${userId}`}, 0))`);
    },

    async find(fact) {
      const { rows } = await db.execute<{ userId: string; day: string }>(
        sql`SELECT "user_id" AS "userId", "day"::text AS "day" FROM ${facts} WHERE "kind" = ${kind(fact.kind)} AND "id" = ${fact.id}::uuid LIMIT 1`,
      );
      return rows[0] ?? null;
    },

    async days(userId, day) {
      const { rows } = await db.execute<StudyDay>(sql`
        SELECT "day"::text AS "day",
          count(DISTINCT "question_id")::int AS "questions",
          sum("focus_seconds")::float8 AS "focusSeconds",
          (count(DISTINCT "id") FILTER (WHERE "kind" = ${kind('mock-exam')}))::int AS "mockExams",
          (count(*) FILTER (WHERE "kind" = ${kind('essay')}))::int AS "essays"
        FROM ${facts}
        WHERE "user_id" = ${userId}::uuid ${day === null ? sql`` : sql`AND "day" = ${day}::date`}
        GROUP BY "fact"."day" ORDER BY "fact"."day"`);
      return rows;
    },

    async students(after, limit) {
      const { rows } = await db.execute<{ userId: string }>(
        sql`SELECT ${users.id} AS "userId" FROM ${users}
          CROSS JOIN LATERAL (SELECT 1 FROM ${facts} WHERE "fact"."user_id" = ${users.id} LIMIT 1) AS "active"
          ${after === null ? sql`` : sql`WHERE ${users.id} > ${after}::uuid`}
          ORDER BY ${users.id} LIMIT ${limit}`,
      );
      return rows.map((r) => r.userId);
    },
  };
}

export function studyDayWriter(db: Executor): StudyDayWriter {
  return {
    async replace(userId, day, rows) {
      await db.delete(studyDaily).where(and(eq(studyDaily.userId, userId), day === null ? undefined : eq(studyDaily.day, day)));
      for (let i = 0; i < rows.length; i += INSERT_BATCH) {
        await db.insert(studyDaily).values(rows.slice(i, i + INSERT_BATCH).map((row) => ({ ...row, userId, asOf: sql`now()` })));
      }
    },
  };
}

export function studyDayReadStore(db: Executor): StudyDayReadStore {
  return {
    async all(userId) {
      return db.select().from(studyDaily).where(eq(studyDaily.userId, userId)).orderBy(asc(studyDaily.day));
    },
  };
}
