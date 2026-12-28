import { eq, sql } from 'drizzle-orm';

import type {
  MockExamRepository,
  QuestionAnswerRepository,
  RoutineProgressRepository,
} from '../../application/ports/study-records.port.ts';
import type { Executor } from './database.ts';
import { practiceAnswers } from './schema-content.ts';
import { focusSessions } from './schema-study.ts';
import { mockExams } from './schema.ts';

export function questionAnswerRepository(db: Executor): QuestionAnswerRepository {
  return {
    async insert(answer) {
      await db.insert(practiceAnswers).values(answer);
    },
  };
}

export function routineProgressRepository(db: Executor): RoutineProgressRepository {
  return {
    async insert(session) {
      await db.insert(focusSessions).values(session);
    },

    async find(id) {
      const [row] = await db.select().from(focusSessions).where(eq(focusSessions.id, id));
      return row ?? null;
    },
  };
}

export function mockExamRepository(db: Executor): MockExamRepository {
  const record = {
    id: mockExams.id,
    userId: mockExams.userId,
    status: mockExams.status,
    version: mockExams.version,
    result: mockExams.result,
    createdAt: mockExams.createdAt,
  };

  return {
    async insert(mockExam) {
      const rows = await db
        .insert(mockExams)
        .values({ ...mockExam, status: 'processing', version: 1 })
        .onConflictDoNothing({ target: mockExams.id })
        .returning({ id: mockExams.id });
      return rows.length > 0;
    },

    async find(id) {
      const [row] = await db.select(record).from(mockExams).where(eq(mockExams.id, id));
      return row ?? null;
    },

    async lock(id) {
      const [row] = await db
        .select({ ...record, payload: mockExams.payload })
        .from(mockExams)
        .where(eq(mockExams.id, id))
        .for('update');
      return row ?? null;
    },

    async complete(id, result, at) {
      const [row] = await db
        .update(mockExams)
        .set({ status: 'completed', result, version: sql`${mockExams.version} + 1`, updatedAt: at })
        .where(eq(mockExams.id, id))
        .returning({ version: mockExams.version });
      if (!row) throw new Error('Simulado não encontrado');
      return row.version;
    },
  };
}
