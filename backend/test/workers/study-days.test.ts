import { randomUUID } from 'node:crypto';

import pino from 'pino';
import { beforeEach, describe, expect, it } from 'vitest';

import { makeAnswerQuestionHandler } from '../../src/application/commands/answer-question.handler.ts';
import { makeCompleteMockExamHandler } from '../../src/application/commands/complete-mock-exam.handler.ts';
import { makeRecordRoutineProgressHandler } from '../../src/application/commands/record-routine-progress.handler.ts';
import { makeSubmitEssayHandler } from '../../src/application/commands/submit-essay.handler.ts';
import { rebuildStudyDays } from '../../src/application/events/study-day.projector.ts';
import { makeGetStudyStreakHandler } from '../../src/application/queries/get-study-streak.handler.ts';
import { localDay } from '../../src/domain/study/local-day.ts';
import { studyStreak } from '../../src/domain/study/study-streak.ts';
import { makeMockExamProcessor } from '../../src/workers/mock-exam-processing/mock-exam-processing.worker.ts';
import { makeProjectionsProcessor } from '../../src/workers/projections/projections.worker.ts';
import { examplePaper, exampleQuestion, seedPaper } from '../support/content-memory-store.ts';
import { memoryEssayImages } from '../support/essay-images.ts';
import { answerTo, mockExamOf } from '../support/exam-commands.ts';
import { memoryStore, TEST_ESSAY_RULES } from '../support/memory-store.ts';

const logger = pino({ level: 'silent' });
let clock: Date;
const now = () => clock;
let store: ReturnType<typeof memoryStore>;
const paper = examplePaper({ questionCount: 6 });
const questions = [1, 2, 3, 4, 5, 6].map((n) => exampleQuestion(paper.id, n));

beforeEach(() => {
  clock = new Date('2026-10-31T12:00:00Z');
  store = memoryStore(now);
  seedPaper(store.state.content, { ...paper }, questions.map((q) => ({ ...q })));
});

const deps = () => ({ uow: store.uow, now, newId: randomUUID });
const command = <T>(payload: T, issuedAt = clock.toISOString()) => ({ commandId: randomUUID(), issuedAt, payload });
const answer = (n: number, issuedAt?: string) => makeAnswerQuestionHandler(deps())('user-1', command(answerTo(questions[n]?.id ?? ''), issuedAt));
const answers = async (count: number, issuedAt?: string) => {
  for (let n = 0; n < count; n += 1) await answer(n, issuedAt);
};
const focus = (startedAt: string, focusSeconds: number, breakSeconds = 0) =>
  makeRecordRoutineProgressHandler(deps())('user-1', command({ method: 'pomodoro' as const, startedAt, focusSeconds, breakSeconds, completed: true }));
const read = () => makeGetStudyStreakHandler({ reads: store.studyDayReads, now, dayOf: localDay, streakOf: studyStreak })('user-1');
const days = () => [...store.state.studyDays.values()].map(({ day, questions, focusSeconds, mockExams, essays }) => ({ day, questions, focusSeconds, mockExams, essays }));

/** Entrega aos Workers tudo o que está no outbox, de trás para a frente se `reversed`. */
async function deliver({ reversed = false } = {}) {
  const grade = makeMockExamProcessor({ ...deps(), logger });
  for (const { message } of [...store.state.outbox]) if (message.type === 'MockExamCompleted') await grade({ jobId: 'j', message, attemptsMade: 0, maxAttempts: 5 });
  const project = makeProjectionsProcessor({ uow: store.uow, logger });
  const pending = [...store.state.outbox];
  for (const { message } of reversed ? pending.reverse() : pending) await project({ jobId: 'j', message, attemptsMade: 0, maxAttempts: 5 });
}

describe('dias de estudo', () => {
  it('só conta a partir de 5 questões diferentes', async () => {
    await answers(4);
    for (let i = 0; i < 5; i += 1) await answer(0);
    await deliver();
    expect((await read()).today).toEqual({ questions: 4, focusSeconds: 0, done: false });
    await answer(4);
    await deliver();
    expect(await read()).toMatchObject({ current: 1, today: { questions: 5, done: true } });
  });

  it('eventos repetidos e fora de ordem dão os mesmos totais', async () => {
    await answers(5);
    await focus('2026-10-31T10:00:00Z', 600);
    await focus('2026-10-31T11:00:00Z', 300);
    await deliver({ reversed: true });
    await deliver();
    expect(days()).toEqual([{ day: '2026-10-31', questions: 5, focusSeconds: 900, mockExams: 0, essays: 0 }]);
  });

  it('separa 23h59 e 00h01 de Brasília', async () => {
    clock = new Date('2026-11-01T12:00:00Z');
    await answer(0, '2026-11-01T02:59:00Z');
    await answer(1, '2026-11-01T03:01:00Z');
    await deliver();
    expect(days().map((d) => [d.day, d.questions])).toEqual([['2026-10-31', 1], ['2026-11-01', 1]]);
  });

  it('o que foi feito sem conexão conta no dia certo e refaz a sequência', async () => {
    await answers(5, '2026-10-29T15:00:00Z');
    await answers(5);
    await deliver();
    expect(await read()).toMatchObject({ current: 1, longest: 1 });
    await answers(5, '2026-10-30T15:00:00Z');
    await deliver();
    expect(await read()).toMatchObject({ current: 3, longest: 3 });
  });

  it('a sessão de foco conta no dia em que terminou', async () => {
    clock = new Date('2026-11-01T12:00:00Z');
    await focus('2026-11-01T02:50:00Z', 900, 300); // de 23h50 a 00h10 em Brasília
    await deliver();
    expect(days()).toMatchObject([{ day: '2026-11-01', focusSeconds: 900 }]);
  });

  it('com o relógio adiantado, vale o dia do recebimento', async () => {
    await answers(5, '2030-01-01T12:00:00Z');
    await focus('2030-01-01T12:00:00Z', 900);
    await deliver();
    expect(days()).toEqual([{ day: '2026-10-31', questions: 5, focusSeconds: 900, mockExams: 0, essays: 0 }]);
  });

  it('um simulado corrigido basta, mesmo em branco, e a nova correção não o conta de novo', async () => {
    const payload = mockExamOf(paper.id, { startedAt: '2026-10-30T11:00:00Z', finishedAt: '2026-10-30T12:00:00Z' });
    await makeCompleteMockExamHandler(deps())('user-1', command(payload));
    await deliver();
    await deliver();
    expect(days()).toEqual([{ day: '2026-10-30', questions: 0, focusSeconds: 0, mockExams: 1, essays: 0 }]);
    expect(await read()).toMatchObject({ current: 1, today: { done: false } });
  });

  it('a redação que esperou a conexão conta no dia em que foi mandada', async () => {
    const storage = memoryEssayImages();
    store.acceptAi('user-1');
    const essayId = randomUUID();
    storage.upload('user-1', essayId, 1);
    store.setPlan('user-1', 'PREMIUM');
    const submit = makeSubmitEssayHandler({ ...deps(), images: storage.images, rules: TEST_ESSAY_RULES, maxImageBytes: 100 });
    await submit('user-1', command({ essayId, themeId: store.addTheme(), pageCount: 1 }, '2026-10-30T23:00:00Z'));
    await deliver();
    expect(days()).toEqual([{ day: '2026-10-30', questions: 0, focusSeconds: 0, mockExams: 0, essays: 1 }]);
  });

  it('a reconstrução dá o mesmo resultado da projeção e apaga o que sobrou', async () => {
    await answers(5, '2026-10-29T15:00:00Z');
    await focus('2026-10-31T10:00:00Z', 900);
    await deliver();
    const projected = structuredClone(store.state.studyDays);
    store.state.studyDays.set('user-1|2026-01-01', { userId: 'user-1', day: '2026-01-01', questions: 9, focusSeconds: 0, mockExams: 0, essays: 0, asOf: now() });
    expect(await rebuildStudyDays(store.uow)).toBe(1);
    expect(store.state.studyDays).toEqual(projected);
  });
});
