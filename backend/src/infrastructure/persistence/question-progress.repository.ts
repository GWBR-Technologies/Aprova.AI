import { and, asc, eq, getTableColumns, gt, isNotNull, lt, sql } from 'drizzle-orm';

import type { AnswerHistory, QuestionProgressReadStore, QuestionProgressWriter } from '../../application/ports/question-progress.port.ts';
import type { Executor } from './database.ts';
import { practiceAnswers, questionProgress, questionView } from './schema-content.ts';
import { mockExams } from './schema.ts';

import type { OptionId } from '@contracts/queries/get-exam-paper-questions.query.ts';

// O Postgres aceita no máximo 65.535 parâmetros por comando, e cada linha usa 14.
const INSERT_BATCH = 1_000;

const uuids = (ids: string[]) => sql`ANY(${sql.param(ids)}::uuid[])`;

export function answerHistory(db: Executor): AnswerHistory {
  const answer = sql.raw('"answer"');
  const mockExamAnswers = sql`jsonb_array_elements(${mockExams.payload}->'answers') AS ${answer}`;
  const questionId = sql<string>`(${answer}->>'questionId')::uuid`;
  const selectedOption = sql<OptionId>`${answer}->>'selectedOption'`;
  // Só o simulado já corrigido, e sem as questões em branco.
  const graded = and(eq(mockExams.status, 'completed'), isNotNull(selectedOption));

  return {
    async lock(userId) {
      await db.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`question_progress:${userId}`}, 0))`);
    },

    async ofPracticeAnswer(answerId) {
      const [row] = await db.select().from(practiceAnswers).where(eq(practiceAnswers.id, answerId));
      return row ? { userId: row.userId, questionIds: [row.questionId] } : null;
    },

    async ofMockExam(mockExamId) {
      const rows = await db
        .select({ userId: mockExams.userId, questionId })
        .from(mockExams)
        .crossJoinLateral(mockExamAnswers)
        .where(and(eq(mockExams.id, mockExamId), graded));
      return rows[0] ? { userId: rows[0].userId, questionIds: rows.map((r) => r.questionId) } : null;
    },

    async answers(userId, questionIds) {
      const practice = db
        .select({ questionId: practiceAnswers.questionId, selectedOption: practiceAnswers.selectedOption, answeredAt: practiceAnswers.answeredAt, id: practiceAnswers.id })
        .from(practiceAnswers)
        .where(and(eq(practiceAnswers.userId, userId), questionIds ? sql`${practiceAnswers.questionId} = ${uuids(questionIds)}` : undefined));
      // Hora do fim no aparelho, porque o simulado pode ter sido feito sem conexão; nunca depois do recebimento.
      const answeredAt = sql<Date>`least((${mockExams.payload}->>'finishedAt')::timestamptz, ${mockExams.createdAt})`;
      const exams = db
        .select({ questionId, selectedOption, answeredAt, id: mockExams.id })
        .from(mockExams)
        .crossJoinLateral(mockExamAnswers)
        .where(and(eq(mockExams.userId, userId), graded, questionIds ? sql`${questionId} = ${uuids(questionIds)}` : undefined));
      // O id desempata respostas do mesmo instante, para a reconstrução dar sempre o mesmo resultado.
      return practice.unionAll(exams).orderBy(asc(practiceAnswers.answeredAt), asc(practiceAnswers.id));
    },

    async respondents(after, limit) {
      const rows = await db
        .select({ userId: practiceAnswers.userId })
        .from(practiceAnswers)
        .where(after ? gt(practiceAnswers.userId, after) : undefined)
        .union(
          db
            .select({ userId: mockExams.userId })
            .from(mockExams)
            .where(and(eq(mockExams.status, 'completed'), after ? gt(mockExams.userId, after) : undefined)),
        )
        .orderBy(asc(practiceAnswers.userId))
        .limit(limit);
      return rows.map((r) => r.userId);
    },
  };
}

export function questionProgressWriter(db: Executor): QuestionProgressWriter {
  return {
    async replace(userId, questionIds, rows) {
      await db.delete(questionProgress).where(and(eq(questionProgress.userId, userId), questionIds ? sql`${questionProgress.questionId} = ${uuids(questionIds)}` : undefined));
      for (let i = 0; i < rows.length; i += INSERT_BATCH) {
        await db.insert(questionProgress).values(rows.slice(i, i + INSERT_BATCH).map((row) => ({ ...row, userId, asOf: sql`now()` })));
      }
    },

    async syncSubjects(paperId) {
      const { area, subject } = getTableColumns(questionView);
      await db
        .update(questionProgress)
        .set({ area: sql`${area}`, subject: sql`${subject}`, asOf: sql`now()` })
        .from(questionView)
        .where(
          and(
            eq(questionView.paperId, paperId),
            eq(questionProgress.questionId, questionView.id),
            sql`(${questionProgress.area}, ${questionProgress.subject}) IS DISTINCT FROM (${area}, ${subject})`,
          ),
        );
    },

    async outdated(paperId, limit) {
      return db
        .select({ userId: questionProgress.userId, questionIds: sql<string[]>`array_agg(${questionProgress.questionId}::text)` })
        .from(questionProgress)
        .innerJoin(questionView, eq(questionView.id, questionProgress.questionId))
        .where(and(eq(questionView.paperId, paperId), lt(questionProgress.answerKeyVersion, questionView.answerKeyVersion)))
        .groupBy(questionProgress.userId)
        .limit(limit);
    },
  };
}

export function questionProgressReadStore(db: Executor): QuestionProgressReadStore {
  return {
    async answered(userId, { after, limit }) {
      return db
        .select()
        .from(questionProgress)
        .where(and(eq(questionProgress.userId, userId), after ? gt(questionProgress.questionId, after) : undefined))
        .orderBy(asc(questionProgress.questionId))
        .limit(limit);
    },
  };
}
