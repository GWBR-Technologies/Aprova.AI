import { asc, eq, sql } from 'drizzle-orm';

import type { StudyProfileRepository, StudyScheduleRepository } from '../../application/ports/study-plan.port.ts';
import type { Executor } from './database.ts';
import { studyProfiles, studyScheduleBlocks, studySchedules } from './schema-study.ts';

export function studyProfileRepository(db: Executor): StudyProfileRepository {
  return {
    async merge(userId, changes, { answeredAt, now }) {
      // O Drizzle ignora chaves undefined no set: campo ausente mantém o valor guardado.
      const fields = {
        targetExam: changes.targetExam,
        examHorizon: changes.examHorizon,
        examHorizonSetAt: changes.examHorizon === undefined ? undefined : answeredAt,
        dailyStudyMinutes: changes.dailyStudyMinutes,
        hardestArea: changes.hardestArea,
        scoreGoalEnem: changes.scoreGoals?.enem,
        scoreGoalFuvest: changes.scoreGoals?.fuvest,
        scoreGoalUnicamp: changes.scoreGoals?.unicamp,
        pushEnabled: changes.pushEnabled,
        dailyReminderEnabled: changes.dailyReminderEnabled,
        pomodoro: changes.pomodoro,
        updatedAt: now,
      };
      const [row] = await db
        .insert(studyProfiles)
        .values({ userId, ...fields })
        .onConflictDoUpdate({
          target: studyProfiles.userId,
          set: { ...fields, version: sql`${studyProfiles.version} + 1` },
        })
        .returning({ version: studyProfiles.version });
      if (!row) throw new Error('Perfil de estudo não gravado');
      return row.version;
    },

    async find(userId) {
      const [row] = await db.select().from(studyProfiles).where(eq(studyProfiles.userId, userId));
      if (!row) return null;
      return {
        userId: row.userId,
        version: row.version,
        targetExam: row.targetExam,
        examHorizon: row.examHorizon,
        examHorizonSetAt: row.examHorizonSetAt,
        dailyStudyMinutes: row.dailyStudyMinutes,
        hardestArea: row.hardestArea,
        scoreGoals: { enem: row.scoreGoalEnem, fuvest: row.scoreGoalFuvest, unicamp: row.scoreGoalUnicamp },
        pushEnabled: row.pushEnabled,
        dailyReminderEnabled: row.dailyReminderEnabled,
        pomodoro: row.pomodoro,
      };
    },
  };
}

export function studyScheduleRepository(db: Executor): StudyScheduleRepository {
  return {
    async replace(userId, { weekdays, blocks }, now) {
      // O upsert bloqueia a linha do aluno: dois salvamentos simultâneos não misturam blocos.
      const [row] = await db
        .insert(studySchedules)
        .values({ userId, weekdays, updatedAt: now })
        .onConflictDoUpdate({
          target: studySchedules.userId,
          set: { weekdays, updatedAt: now, version: sql`${studySchedules.version} + 1` },
        })
        .returning({ version: studySchedules.version });
      if (!row) throw new Error('Cronograma não gravado');
      await db.delete(studyScheduleBlocks).where(eq(studyScheduleBlocks.userId, userId));
      if (blocks.length > 0) {
        await db.insert(studyScheduleBlocks).values(blocks.map((block, position) => ({ ...block, userId, position })));
      }
      return row.version;
    },

    async find(userId) {
      // Uma única instrução, para nunca juntar os dias de uma versão aos blocos de outra.
      const rows = await db
        .select({ schedule: studySchedules, block: studyScheduleBlocks })
        .from(studySchedules)
        .leftJoin(studyScheduleBlocks, eq(studyScheduleBlocks.userId, studySchedules.userId))
        .where(eq(studySchedules.userId, userId))
        .orderBy(asc(studyScheduleBlocks.position));
      const schedule = rows[0]?.schedule;
      if (!schedule) return null;
      return {
        userId,
        version: schedule.version,
        weekdays: schedule.weekdays,
        blocks: rows.flatMap(({ block }) =>
          block
            ? [
                {
                  blockId: block.blockId,
                  title: block.title,
                  startTime: block.startTime.slice(0, 5), // o Postgres devolve 'HH:MM:SS'
                  durationMinutes: block.durationMinutes,
                  weekdays: block.weekdays,
                  exam: block.exam,
                },
              ]
            : [],
        ),
      };
    },
  };
}
