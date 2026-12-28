import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  primaryKey,
  smallint,
  text,
  time,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { read, users, write } from './schema-base.ts';

import type { FocusMethod } from '@contracts/commands/record-routine-progress.command.ts';
import type {
  DailyStudyMinutes,
  ExamHorizon,
  ExamId,
  PomodoroSettings,
  StudyArea,
} from '@contracts/queries/get-study-profile.query.ts';
import type { StudyBlock, Weekday } from '@contracts/queries/get-study-schedule.query.ts';

const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

// O perfil tem as mesmas colunas no write store e na projeção; nulo é "ainda não informado".
const profileColumns = () => ({
  targetExam: text('target_exam').$type<ExamId>(),
  examHorizon: text('exam_horizon').$type<ExamHorizon>(),
  examHorizonSetAt: timestamptz('exam_horizon_set_at'), // o prazo é relativo ao momento da resposta
  dailyStudyMinutes: integer('daily_study_minutes').$type<DailyStudyMinutes>(),
  hardestArea: text('hardest_area').$type<StudyArea>(),
  scoreGoalEnem: integer('score_goal_enem'),
  scoreGoalFuvest: integer('score_goal_fuvest'),
  scoreGoalUnicamp: integer('score_goal_unicamp'),
  pushEnabled: boolean('push_enabled'),
  dailyReminderEnabled: boolean('daily_reminder_enabled'),
  pomodoro: jsonb('pomodoro').$type<PomodoroSettings>(),
});

export const studyProfiles = write.table(
  'study_profiles',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id),
    ...profileColumns(),
    version: integer('version').notNull().default(1),
    updatedAt: timestamptz('updated_at').notNull().defaultNow(),
  },
  (t) => [
    check('study_profiles_target_exam_check', sql`${t.targetExam} IN ('enem', 'fuvest', 'unicamp', 'outros')`),
    check('study_profiles_exam_horizon_check', sql`${t.examHorizon} IN ('up-to-3-months', '3-to-6-months', 'over-6-months', 'undecided')`),
    check('study_profiles_daily_minutes_check', sql`${t.dailyStudyMinutes} IN (30, 60, 120, 180)`),
    check('study_profiles_hardest_area_check', sql`${t.hardestArea} IN ('linguagens', 'matematica', 'natureza', 'humanas')`),
    check(
      'study_profiles_score_goals_check',
      sql`${t.scoreGoalEnem} BETWEEN 0 AND 1000 AND ${t.scoreGoalFuvest} BETWEEN 0 AND 1000 AND ${t.scoreGoalUnicamp} BETWEEN 0 AND 1000`,
    ),
  ],
);

export const studySchedules = write.table('study_schedules', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id),
  weekdays: smallint('weekdays').array().$type<Weekday[]>().notNull(),
  version: integer('version').notNull().default(1),
  updatedAt: timestamptz('updated_at').notNull().defaultNow(),
});

export const studyScheduleBlocks = write.table(
  'study_schedule_blocks',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => studySchedules.userId),
    blockId: uuid('block_id').notNull(), // gerado no app; único só dentro do cronograma do aluno
    position: integer('position').notNull(),
    title: text('title').notNull(),
    startTime: time('start_time').notNull(), // horário local do aluno, sem fuso
    durationMinutes: integer('duration_minutes').notNull(),
    weekdays: smallint('weekdays').array().$type<Weekday[]>().notNull(),
    exam: text('exam').$type<ExamId>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.blockId] }),
    check('study_schedule_blocks_duration_check', sql`${t.durationMinutes} BETWEEN 1 AND 1440`),
    check('study_schedule_blocks_exam_check', sql`${t.exam} IN ('enem', 'fuvest', 'unicamp', 'outros')`),
  ],
);

// Substitui write.routine_progress, que guardava o payload livre e deixa de receber linhas.
export const focusSessions = write.table(
  'focus_sessions',
  {
    id: uuid('id').primaryKey(), // igual ao commandId
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    method: text('method').$type<FocusMethod>().notNull(),
    startedAt: timestamptz('started_at').notNull(),
    focusSeconds: integer('focus_seconds').notNull(),
    breakSeconds: integer('break_seconds').notNull(),
    completed: boolean('completed').notNull(),
    recordedAt: timestamptz('recorded_at').notNull(),
  },
  (t) => [
    check('focus_sessions_method_check', sql`${t.method} IN ('pomodoro', '52-17', 'flowtime')`),
    check('focus_sessions_seconds_check', sql`${t.focusSeconds} > 0 AND ${t.breakSeconds} >= 0`),
    index('focus_sessions_user').on(t.userId),
  ],
);

export const studyProfileView = read.table('study_profile_view', {
  userId: uuid('user_id').primaryKey(),
  ...profileColumns(),
  aggregateVersion: integer('aggregate_version').notNull(),
  asOf: timestamptz('as_of').notNull(),
});

export const studyScheduleView = read.table('study_schedule_view', {
  userId: uuid('user_id').primaryKey(),
  weekdays: smallint('weekdays').array().$type<Weekday[]>().notNull(),
  blocks: jsonb('blocks').$type<StudyBlock[]>().notNull(),
  aggregateVersion: integer('aggregate_version').notNull(),
  asOf: timestamptz('as_of').notNull(),
});

export const focusDaily = read.table(
  'focus_daily',
  {
    userId: uuid('user_id').notNull(),
    day: date('day', { mode: 'string' }).notNull(), // em America/Sao_Paulo
    method: text('method').$type<FocusMethod>().notNull(),
    sessions: integer('sessions').notNull(),
    completedSessions: integer('completed_sessions').notNull(),
    focusSeconds: bigint('focus_seconds', { mode: 'number' }).notNull(),
    longestFocusSeconds: integer('longest_focus_seconds').notNull(),
    asOf: timestamptz('as_of').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day, t.method] })],
);

// O que o aluno fez em cada dia, refeito a partir do write store (§11.1 do guia). A sequência sai daqui.
export const studyDaily = read.table(
  'study_daily',
  {
    userId: uuid('user_id').notNull(),
    day: date('day', { mode: 'string' }).notNull(), // em America/Sao_Paulo
    questions: integer('questions').notNull(), // diferentes
    focusSeconds: bigint('focus_seconds', { mode: 'number' }).notNull(),
    mockExams: integer('mock_exams').notNull(),
    essays: integer('essays').notNull(),
    asOf: timestamptz('as_of').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);
