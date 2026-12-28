import { randomUUID } from 'node:crypto';

import Fastify, { type FastifyInstance } from 'fastify';
import pino from 'pino';
import { beforeEach, describe, expect, it } from 'vitest';

import { registerErrorHandler } from '../../src/api/errors.ts';
import { registerStudyCommands } from '../../src/api/routes/commands/study.commands.ts';
import { registerStudyRoutes } from '../../src/api/routes/queries/study.routes.ts';
import { makeAnswerQuestionHandler } from '../../src/application/commands/answer-question.handler.ts';
import { makeCompleteMockExamHandler } from '../../src/application/commands/complete-mock-exam.handler.ts';
import { makeRecordRoutineProgressHandler } from '../../src/application/commands/record-routine-progress.handler.ts';
import { makeSaveStudyScheduleHandler } from '../../src/application/commands/save-study-schedule.handler.ts';
import { makeUpdateStudyProfileHandler } from '../../src/application/commands/update-study-profile.handler.ts';
import { makeGetFocusSummaryHandler } from '../../src/application/queries/get-focus-summary.handler.ts';
import { makeGetStudyProfileHandler } from '../../src/application/queries/get-study-profile.handler.ts';
import { makeGetStudyScheduleHandler } from '../../src/application/queries/get-study-schedule.handler.ts';
import { makeGetStudyStreakHandler } from '../../src/application/queries/get-study-streak.handler.ts';
import { localDay } from '../../src/domain/study/local-day.ts';
import { studyStreak } from '../../src/domain/study/study-streak.ts';
import { makeProjectionsProcessor } from '../../src/workers/projections/projections.worker.ts';
import { memoryStore } from '../support/memory-store.ts';

import type { ApiError } from '@contracts/api-error.ts';
import type { FocusSummaryView } from '@contracts/queries/get-focus-summary.query.ts';
import type { StudyProfileView } from '@contracts/queries/get-study-profile.query.ts';
import type { StudyScheduleView } from '@contracts/queries/get-study-schedule.query.ts';
import type { StudyStreakView } from '@contracts/queries/get-study-streak.query.ts';

// Rotas de estudo com handlers reais e armazenamento em memória. O usuário vem do cabeçalho
// x-user só neste teste; a autenticação de verdade é coberta em server.test.ts.
let now: Date;
let store: ReturnType<typeof memoryStore>;
let app: FastifyInstance;

beforeEach(() => {
  now = new Date('2026-10-31T12:00:00Z');
  const clock = () => now;
  store = memoryStore(clock);
  const deps = { uow: store.uow, now: clock, newId: randomUUID };
  const reads = { reads: store.studyReads, now: clock };
  app = Fastify();
  app.decorateRequest('userId', '');
  app.decorateRequest('correlationId', '');
  app.addHook('onRequest', async (request) => {
    request.userId = String(request.headers['x-user'] ?? 'user-1');
  });
  registerErrorHandler(app);
  registerStudyCommands(app, {
    answerQuestion: makeAnswerQuestionHandler(deps),
    recordRoutineProgress: makeRecordRoutineProgressHandler(deps),
    completeMockExam: makeCompleteMockExamHandler(deps),
    updateStudyProfile: makeUpdateStudyProfileHandler(deps),
    saveStudySchedule: makeSaveStudyScheduleHandler(deps),
  });
  registerStudyRoutes(app, {
    getStudyProfile: makeGetStudyProfileHandler(reads),
    getStudySchedule: makeGetStudyScheduleHandler(reads),
    getFocusSummary: makeGetFocusSummaryHandler({ ...reads, dayOf: localDay }),
    getStudyStreak: makeGetStudyStreakHandler({ reads: store.studyDayReads, now: clock, dayOf: localDay, streakOf: studyStreak }),
  });
});

const send = (name: string, payload: unknown, opts: { commandId?: string; user?: string } = {}) =>
  app.inject({
    method: 'POST',
    url: `/commands/${name}`,
    headers: { 'x-user': opts.user ?? 'user-1' },
    payload: { commandId: opts.commandId ?? randomUUID(), issuedAt: '2026-10-31T11:00:00.000Z', payload },
  });

const read = async <T>(url: string, user = 'user-1') => (await app.inject({ url, headers: { 'x-user': user } })).json<T>();

/** Entrega ao Worker de projeções tudo o que está no outbox, inclusive o que já foi entregue. */
async function project() {
  const process = makeProjectionsProcessor({ uow: store.uow, logger: pino({ level: 'silent' }) });
  for (const { message } of store.state.outbox) await process({ jobId: 'j', message, attemptsMade: 0, maxAttempts: 5 });
}

const pomodoro = { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, sessionsUntilLongBreak: 4, soundEnabled: true };

describe('perfil de estudo', () => {
  it('responde campos nulos enquanto o aluno não preencheu nada', async () => {
    expect(await read<StudyProfileView>('/me/study-profile')).toEqual({
      targetExam: null,
      examHorizon: null,
      examHorizonSetAt: null,
      dailyStudyMinutes: null,
      hardestArea: null,
      scoreGoals: { enem: null, fuvest: null, unicamp: null },
      pushEnabled: null,
      dailyReminderEnabled: null,
      pomodoro: null,
      asOf: '2026-10-31T12:00:00.000Z',
    });
  });

  it('a atualização parcial mantém os campos ausentes, inclusive dentro de scoreGoals', async () => {
    const onboarding = { targetExam: 'enem', examHorizon: 'up-to-3-months', dailyStudyMinutes: 60, hardestArea: 'natureza' };
    expect((await send('update-study-profile', onboarding)).statusCode).toBe(202);
    await send('update-study-profile', { scoreGoals: { enem: 750 }, pushEnabled: false });
    await send('update-study-profile', { scoreGoals: { fuvest: 0 }, pomodoro });
    await project();

    expect(await read<StudyProfileView>('/me/study-profile')).toEqual({
      ...onboarding,
      examHorizonSetAt: '2026-10-31T11:00:00.000Z',
      scoreGoals: { enem: 750, fuvest: 0, unicamp: null },
      pushEnabled: false,
      dailyReminderEnabled: null,
      pomodoro,
      asOf: '2026-10-31T12:00:00.000Z',
    });
  });

  it('um reenvio devolve o mesmo 202 e gera um único evento, com a versão do perfil', async () => {
    const commandId = randomUUID();
    const first = await send('update-study-profile', { targetExam: 'fuvest' }, { commandId });
    const replay = await send('update-study-profile', { targetExam: 'fuvest' }, { commandId });
    const conflict = await send('update-study-profile', { targetExam: 'enem' }, { commandId });
    await send('update-study-profile', { targetExam: 'unicamp' });

    expect(replay.json()).toEqual(first.json());
    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect(conflict.statusCode).toBe(409);
    expect(store.state.outbox.map((r) => [r.message.type, r.message.aggregateId, r.message.aggregateVersion])).toEqual([
      ['StudyProfileUpdated', 'user-1', 1],
      ['StudyProfileUpdated', 'user-1', 2],
    ]);
  });

  it('um aluno não lê nem altera o perfil de outro, mesmo mandando userId no payload', async () => {
    await send('update-study-profile', { targetExam: 'enem', userId: 'user-2' });
    await project();
    expect((await read<StudyProfileView>('/me/study-profile', 'user-2')).targetExam).toBeNull();
    expect((await read<StudyProfileView>('/me/study-profile')).targetExam).toBe('enem');
  });

  it.each([
    ['sem nenhum campo', {}],
    ['scoreGoals vazio', { scoreGoals: {} }],
    ['nulo no lugar de ausente', { targetExam: null }],
    ['vestibular desconhecido', { targetExam: 'outro' }],
    ['tempo fora das opções', { dailyStudyMinutes: 45 }],
    ['nota acima de 1000', { scoreGoals: { enem: 1001 } }],
    ['nota fracionada', { scoreGoals: { enem: 700.5 } }],
    ['Pomodoro incompleto', { pomodoro: { focusMinutes: 25 } }],
    ['foco abaixo do mínimo da tela', { pomodoro: { ...pomodoro, focusMinutes: 4 } }],
  ])('recusa %s', async (_, payload) => {
    const res = await send('update-study-profile', payload);
    expect(res.statusCode).toBe(400);
    expect(res.json<ApiError>().code).toBe('VALIDATION_FAILED');
    expect(store.state.outbox).toHaveLength(0);
  });
});

const block = (over: object = {}) => ({
  blockId: randomUUID(),
  title: 'Matemática · Funções',
  startTime: '19:00',
  durationMinutes: 45,
  weekdays: [1, 4],
  exam: 'enem',
  ...over,
});

describe('cronograma', () => {
  it('responde listas vazias enquanto não há cronograma', async () => {
    expect(await read<StudyScheduleView>('/me/study-schedule')).toEqual({ weekdays: [], blocks: [], asOf: '2026-10-31T12:00:00.000Z' });
  });

  it('salvar substitui o cronograma inteiro e mantém a ordem dos blocos', async () => {
    const [a, b, c] = [block(), block({ startTime: '06:30' }), block({ title: 'Revisão' })];
    await send('save-study-schedule', { weekdays: [1, 2, 3], blocks: [a, b] });
    await send('save-study-schedule', { weekdays: [5], blocks: [c, a] });
    await project();
    expect(await read<StudyScheduleView>('/me/study-schedule')).toMatchObject({ weekdays: [5], blocks: [c, a] });

    await send('save-study-schedule', { weekdays: [], blocks: [] });
    await project();
    expect(await read<StudyScheduleView>('/me/study-schedule')).toMatchObject({ weekdays: [], blocks: [] });
  });

  const repeated = block();
  it.each([
    ['horário inexistente', { blocks: [block({ startTime: '24:00' })] }],
    ['horário sem zero à esquerda', { blocks: [block({ startTime: '7:00' })] }],
    ['duração zero', { blocks: [block({ durationMinutes: 0 })] }],
    ['duração maior que um dia', { blocks: [block({ durationMinutes: 1441 })] }],
    ['bloco sem dia', { blocks: [block({ weekdays: [] })] }],
    ['dia repetido no bloco', { blocks: [block({ weekdays: [1, 1] })] }],
    ['dia fora da semana', { weekdays: [7] }],
    ['título em branco', { blocks: [block({ title: '   ' })] }],
    ['blockId repetido', { blocks: [repeated, { ...repeated, blockId: repeated.blockId.toUpperCase() }] }],
    ['blocos demais', { blocks: Array.from({ length: 101 }, () => block()) }],
  ])('recusa %s', async (_, over) => {
    const res = await send('save-study-schedule', { weekdays: [1], blocks: [], ...over });
    expect(res.statusCode).toBe(400);
    expect(store.state.outbox).toHaveLength(0);
  });
});

describe('sessões de foco', () => {
  const session = (over: object = {}) => ({
    method: 'pomodoro',
    startedAt: '2026-10-31T10:00:00.000Z',
    focusSeconds: 1500,
    breakSeconds: 300,
    completed: true,
    ...over,
  });
  const zero = { sessions: 0, completedSessions: 0, focusSeconds: 0, longestFocusSeconds: 0 };

  it('responde totais zerados sem sessões', async () => {
    expect(await read<FocusSummaryView>('/me/focus-summary')).toEqual({
      date: '2026-10-31',
      total: zero,
      byMethod: { pomodoro: zero, '52-17': zero, flowtime: zero },
      asOf: '2026-10-31T12:00:00.000Z',
    });
  });

  it('soma o dia por método e não conta de novo um evento reentregue', async () => {
    await send('record-routine-progress', session());
    await send('record-routine-progress', session({ focusSeconds: 600, completed: false }));
    await send('record-routine-progress', session({ method: 'flowtime', focusSeconds: 3480 }));
    await send('record-routine-progress', session({ focusSeconds: 999 }), { user: 'user-2' });
    await project();
    await project();

    expect(await read<FocusSummaryView>('/me/focus-summary')).toEqual({
      date: '2026-10-31',
      total: { sessions: 3, completedSessions: 2, focusSeconds: 5580, longestFocusSeconds: 3480 },
      byMethod: {
        pomodoro: { sessions: 2, completedSessions: 1, focusSeconds: 2100, longestFocusSeconds: 1500 },
        '52-17': zero,
        flowtime: { sessions: 1, completedSessions: 1, focusSeconds: 3480, longestFocusSeconds: 3480 },
      },
      asOf: '2026-10-31T12:00:00.000Z',
    });
  });

  it('usa o dia de São Paulo, tanto da sessão quanto da consulta', async () => {
    now = new Date('2026-11-01T02:59:00Z'); // 23h59 de 31/10 em Brasília
    await send('record-routine-progress', session({ startedAt: '2026-11-01T02:30:00Z' }));
    await send('record-routine-progress', session({ startedAt: '2026-11-01T00:10:00-03:00', focusSeconds: 60 }));
    await project();
    expect(await read<FocusSummaryView>('/me/focus-summary')).toMatchObject({ date: '2026-10-31', total: { sessions: 1, focusSeconds: 1500 } });

    now = new Date('2026-11-01T03:30:00Z');
    expect(await read<FocusSummaryView>('/me/focus-summary')).toMatchObject({ date: '2026-11-01', total: { sessions: 1, focusSeconds: 60 } });
  });

  it.each([
    ['payload livre', { a: 1 }],
    ['método desconhecido', session({ method: 'outro' })],
    ['sem tempo focado', session({ focusSeconds: 0 })],
    ['pausa negativa', session({ breakSeconds: -1 })],
    ['início sem fuso', session({ startedAt: '2026-10-31T10:00:00' })],
  ])('recusa %s', async (_, payload) => {
    expect((await send('record-routine-progress', payload)).statusCode).toBe(400);
    expect(store.state.study.focusSessions.size).toBe(0);
  });
});

describe('sequência de dias', () => {
  it('responde zerada para quem ainda não estudou e soma o foco do próprio aluno', async () => {
    expect(await read<StudyStreakView>('/me/study-streak')).toMatchObject({ current: 0, longest: 0, today: { questions: 0, focusSeconds: 0, done: false }, asOf: '2026-10-31T12:00:00.000Z' });

    const session = { method: 'pomodoro', startedAt: '2026-10-31T10:00:00.000Z', focusSeconds: 900, breakSeconds: 0, completed: true };
    await send('record-routine-progress', session);
    await project();
    const mine = await read<StudyStreakView>('/me/study-streak');
    expect(mine).toMatchObject({ current: 1, longest: 1, today: { questions: 0, focusSeconds: 900, done: true } });
    expect(mine.week.map((d) => d.date)).toEqual(['25', '26', '27', '28', '29', '30', '31'].map((d) => `2026-10-${d}`));
    expect(mine.week.filter((d) => d.studied)).toEqual([{ date: '2026-10-31', studied: true }]);
    expect(await read<StudyStreakView>('/me/study-streak', 'user-2')).toMatchObject({ current: 0, today: { focusSeconds: 0 } });
  });
});
