import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { makeAnswerQuestionHandler } from '../../../application/commands/answer-question.handler.ts';
import type { makeCompleteMockExamHandler } from '../../../application/commands/complete-mock-exam.handler.ts';
import type { makeRecordRoutineProgressHandler } from '../../../application/commands/record-routine-progress.handler.ts';
import type { makeSaveStudyScheduleHandler } from '../../../application/commands/save-study-schedule.handler.ts';
import type { makeUpdateStudyProfileHandler } from '../../../application/commands/update-study-profile.handler.ts';
import { registerCommand } from './command-route.ts';

import type { AnswerQuestionPayload } from '@contracts/commands/answer-question.command.ts';
import type { CompleteMockExamPayload } from '@contracts/commands/complete-mock-exam.command.ts';
import type { RecordRoutineProgressPayload } from '@contracts/commands/record-routine-progress.command.ts';
import type { SaveStudySchedulePayload } from '@contracts/commands/save-study-schedule.command.ts';
import type { UpdateStudyProfilePayload } from '@contracts/commands/update-study-profile.command.ts';
import type { OptionId } from '@contracts/queries/get-exam-paper-questions.query.ts';
import type { ExamId } from '@contracts/queries/get-study-profile.query.ts';
import type { Weekday } from '@contracts/queries/get-study-schedule.query.ts';

export type StudyCommandHandlers = {
  answerQuestion: ReturnType<typeof makeAnswerQuestionHandler>;
  recordRoutineProgress: ReturnType<typeof makeRecordRoutineProgressHandler>;
  completeMockExam: ReturnType<typeof makeCompleteMockExamHandler>;
  updateStudyProfile: ReturnType<typeof makeUpdateStudyProfileHandler>;
  saveStudySchedule: ReturnType<typeof makeSaveStudyScheduleHandler>;
};

// Limites técnicos: o inteiro do Postgres e uma folga sobre a maior prova.
const MAX_INT = 2_147_483_647;
const MAX_ANSWERS = 300;

const optionSchema = z.enum(['A', 'B', 'C', 'D', 'E']) satisfies z.ZodType<OptionId>;

const answerQuestionSchema = z.object({
  questionId: z.uuid().toLowerCase(),
  selectedOption: optionSchema,
  answerKeyVersion: z.number().int().min(1).max(MAX_INT),
}) satisfies z.ZodType<AnswerQuestionPayload>;

const completeMockExamSchema = z
  .object({
    mockExamId: z.uuid(),
    paperId: z.uuid(),
    foreignLanguage: z.enum(['en', 'es']).nullable(),
    startedAt: z.iso.datetime({ offset: true }),
    finishedAt: z.iso.datetime({ offset: true }),
    answers: z
      .array(z.object({ questionId: z.uuid().toLowerCase(), selectedOption: optionSchema.nullable() }))
      .max(MAX_ANSWERS)
      .refine((answers) => new Set(answers.map((a) => a.questionId)).size === answers.length),
  })
  .refine((exam) => Date.parse(exam.finishedAt) >= Date.parse(exam.startedAt), { path: ['finishedAt'] }) satisfies z.ZodType<CompleteMockExamPayload>;

const examSchema = z.enum(['enem', 'fuvest', 'unicamp', 'outros']) satisfies z.ZodType<ExamId>;
const scoreGoal = z.number().int().min(0).max(1000).optional();

// Os intervalos do Pomodoro são os da tela de configuração.
const updateStudyProfileSchema = z
  .object({
    targetExam: examSchema.optional(),
    examHorizon: z.enum(['up-to-3-months', '3-to-6-months', 'over-6-months', 'undecided']).optional(),
    dailyStudyMinutes: z.literal([30, 60, 120, 180]).optional(),
    hardestArea: z.enum(['linguagens', 'matematica', 'natureza', 'humanas']).optional(),
    scoreGoals: z.object({ enem: scoreGoal, fuvest: scoreGoal, unicamp: scoreGoal }).refine(hasAnyField).optional(),
    pushEnabled: z.boolean().optional(),
    dailyReminderEnabled: z.boolean().optional(),
    pomodoro: z
      .object({
        focusMinutes: z.number().int().min(5).max(60),
        shortBreakMinutes: z.number().int().min(1).max(30),
        longBreakMinutes: z.number().int().min(5).max(45),
        sessionsUntilLongBreak: z.number().int().min(2).max(8),
        soundEnabled: z.boolean(),
      })
      .optional(),
  })
  .refine(hasAnyField) satisfies z.ZodType<UpdateStudyProfilePayload>;

// Limites técnicos, para conter o tamanho do que é guardado; não são regra de produto.
const MAX_BLOCKS = 100;
const MAX_TITLE_CHARS = 120;
const DAY_MINUTES = 24 * 60;
const DAY_SECONDS = DAY_MINUTES * 60;

const weekdaysSchema = z
  .array(z.literal([0, 1, 2, 3, 4, 5, 6]) satisfies z.ZodType<Weekday>)
  .refine((days) => new Set(days).size === days.length);

const saveStudyScheduleSchema = z.object({
  weekdays: weekdaysSchema,
  blocks: z
    .array(
      z.object({
        blockId: z.uuid().toLowerCase(),
        title: z.string().trim().min(1).max(MAX_TITLE_CHARS),
        startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
        durationMinutes: z.number().int().min(1).max(DAY_MINUTES),
        weekdays: weekdaysSchema.refine((days) => days.length > 0),
        exam: examSchema,
      }),
    )
    .max(MAX_BLOCKS)
    .refine((blocks) => new Set(blocks.map((b) => b.blockId)).size === blocks.length),
}) satisfies z.ZodType<SaveStudySchedulePayload>;

const recordRoutineProgressSchema = z.object({
  method: z.enum(['pomodoro', '52-17', 'flowtime']),
  startedAt: z.iso.datetime({ offset: true }),
  focusSeconds: z.number().int().min(1).max(DAY_SECONDS),
  breakSeconds: z.number().int().min(0).max(DAY_SECONDS),
  completed: z.boolean(),
}) satisfies z.ZodType<RecordRoutineProgressPayload>;

function hasAnyField(value: object): boolean {
  return Object.values(value).some((field) => field !== undefined);
}

export function registerStudyCommands(app: FastifyInstance, handlers: StudyCommandHandlers) {
  registerCommand(app, 'answer-question', answerQuestionSchema, handlers.answerQuestion);
  registerCommand(app, 'record-routine-progress', recordRoutineProgressSchema, handlers.recordRoutineProgress);
  registerCommand(app, 'complete-mock-exam', completeMockExamSchema, handlers.completeMockExam);
  registerCommand(app, 'update-study-profile', updateStudyProfileSchema, handlers.updateStudyProfile);
  registerCommand(app, 'save-study-schedule', saveStudyScheduleSchema, handlers.saveStudySchedule);
}
