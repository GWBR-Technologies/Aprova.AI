import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { asc, eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pino from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { makeAnswerQuestionHandler } from '../../src/application/commands/answer-question.handler.ts';
import { makeCompleteMockExamHandler } from '../../src/application/commands/complete-mock-exam.handler.ts';
import { makeRecordRoutineProgressHandler } from '../../src/application/commands/record-routine-progress.handler.ts';
import { rebuildStudyDays } from '../../src/application/events/study-day.projector.ts';
import type { DomainEvent, OutboxMessage } from '../../src/application/messages.ts';
import { makeGetStudyStreakHandler } from '../../src/application/queries/get-study-streak.handler.ts';
import { localDay } from '../../src/domain/study/local-day.ts';
import { studyStreak } from '../../src/domain/study/study-streak.ts';
import { createDatabase, type Database } from '../../src/infrastructure/persistence/database.ts';
import { answerKeys, examPapers, questions } from '../../src/infrastructure/persistence/schema-content.ts';
import { studyDaily } from '../../src/infrastructure/persistence/schema-study.ts';
import { essays, outbox } from '../../src/infrastructure/persistence/schema.ts';
import { studyDayReadStore } from '../../src/infrastructure/persistence/study-day.repository.ts';
import { drizzleUnitOfWork } from '../../src/infrastructure/persistence/unit-of-work.ts';
import { makeMockExamProcessor } from '../../src/workers/mock-exam-processing/mock-exam-processing.worker.ts';
import { makeProjectionsProcessor } from '../../src/workers/projections/projections.worker.ts';
import { examplePaper, exampleQuestion, type StoredQuestion } from '../support/content-memory-store.ts';
import { answerTo, mockExamOf } from '../support/exam-commands.ts';

// Postgres real, com os papéis restritos da API e dos Workers. Recria os esquemas: use só uma
// instância descartável em TEST_DATABASE_URL. Todas as questões são inventadas.
const dbUrl = process.env.TEST_DATABASE_URL;
const logger = pino({ level: 'silent' });

describe.skipIf(!dbUrl)('integração dos dias de estudo', () => {
  let owner: Database;
  let apiDb: Database;
  let workerDb: Database;
  let userId: string;
  let paperId: string;
  let paperQuestions: StoredQuestion[];
  const clock = new Date('2026-11-02T12:00:00Z');
  const now = () => clock;

  const asRole = (role: 'aprova_api' | 'aprova_worker') => {
    const url = new URL(dbUrl ?? '');
    url.searchParams.set('options', `-c role=${role}`);
    return createDatabase(url.toString(), 5);
  };

  beforeAll(async () => {
    owner = createDatabase(dbUrl ?? '', 2);
    for (const schema of ['write', 'read', 'drizzle']) await owner.execute(sql`DROP SCHEMA IF EXISTS ${sql.identifier(schema)} CASCADE`);
    await migrate(owner, { migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)) });
    apiDb = asRole('aprova_api');
    workerDb = asRole('aprova_worker');
  });

  afterAll(async () => {
    await Promise.all([apiDb?.$client.end(), workerDb?.$client.end(), owner?.$client.end()]);
  });

  beforeEach(async () => {
    await owner.execute(sql`TRUNCATE write.users, write.exam_papers, write.mock_exams, write.outbox, read.study_daily, read.question_progress, read.mock_exam_view, read.essay_view, read.focus_daily CASCADE`);
    userId = await newUser();
    const { version: contentVersion, aggregateVersion: version, ...paper } = examplePaper({ questionCount: 5 });
    paperId = paper.id;
    paperQuestions = [1, 2, 3, 4, 5].map((n) => exampleQuestion(paperId, n));
    await owner.insert(examPapers).values({ ...paper, contentVersion, version, booklet: 'EXEMPLO', retrievedAt: clock, updatedAt: clock });
    await owner.insert(questions).values(paperQuestions);
    await owner.insert(answerKeys).values(
      paperQuestions.map((q) => ({ questionId: q.id, version: 1, correctOption: 'B' as const, officialStatus: 'final' as const, sourceUrl: 'https://exemplo.invalid/gabarito', createdAt: clock })),
    );
  });

  const newUser = () => drizzleUnitOfWork(apiDb).run((tx) => tx.users.findOrCreate('google', randomUUID()));
  const deps = () => ({ uow: drizzleUnitOfWork(apiDb), now, newId: randomUUID });
  const command = <T>(payload: T, issuedAt = clock.toISOString()) => ({ commandId: randomUUID(), issuedAt, payload });
  const answer = (n: number, at?: string, user = userId) => makeAnswerQuestionHandler(deps())(user, command(answerTo(paperQuestions[n]?.id ?? ''), at));
  const focus = (startedAt: string, focusSeconds: number, breakSeconds = 0) =>
    makeRecordRoutineProgressHandler(deps())(userId, command({ method: 'pomodoro' as const, startedAt, focusSeconds, breakSeconds, completed: true }));
  const project = (message: OutboxMessage) =>
    makeProjectionsProcessor({ uow: drizzleUnitOfWork(workerDb), logger })({ jobId: 'j', message, attemptsMade: 0, maxAttempts: 5 });
  const events = async () => (await owner.select({ envelope: outbox.envelope }).from(outbox).orderBy(outbox.id)).map((r) => r.envelope as DomainEvent);
  const rows = async (user = userId) =>
    (await owner.select().from(studyDaily).where(eq(studyDaily.userId, user)).orderBy(asc(studyDaily.day))).map(({ day, questions, focusSeconds, mockExams, essays }) => [day, questions, focusSeconds, mockExams, essays]);
  const streak = () => makeGetStudyStreakHandler({ reads: studyDayReadStore(apiDb), now, dayOf: localDay, streakOf: studyStreak })(userId);

  async function mockExam(answered: number, finishedAt: string) {
    const answers = paperQuestions.map((q, i) => ({ questionId: q.id, selectedOption: i < answered ? ('A' as const) : null }));
    await makeCompleteMockExamHandler(deps())(userId, command(mockExamOf(paperId, { startedAt: '2026-10-30T11:00:00Z', finishedAt, answers })));
    const completed = (await events()).at(-1);
    if (!completed) throw new Error('evento de conclusão ausente');
    await makeMockExamProcessor({ uow: drizzleUnitOfWork(workerDb), logger, now, newId: randomUUID })({ jobId: 'j', message: completed, attemptsMade: 0, maxAttempts: 5 });
  }

  it('entregas simultâneas, repetidas e fora de ordem chegam aos mesmos dias', async () => {
    for (const n of [0, 1, 2, 3, 4, 0]) await answer(n, '2026-11-01T02:59:00Z');
    await answer(0, '2026-11-01T03:01:00Z');
    await focus('2026-11-02T02:50:00Z', 900, 300); // termina às 0h10 de Brasília
    await focus('2026-11-02T10:00:00Z', 60);
    const all = await events();
    await Promise.all([...all, ...all.toReversed(), ...all].map(project));

    expect(await rows()).toEqual([
      ['2026-10-31', 5, 0, 0, 0],
      ['2026-11-01', 1, 0, 0, 0],
      ['2026-11-02', 0, 960, 0, 0],
    ]);
    expect(await streak()).toMatchObject({ current: 1, longest: 1, today: { questions: 0, focusSeconds: 960, done: true } });
  });

  it('soma questões do simulado às avulsas sem repetir, e o simulado em branco vale um', async () => {
    await answer(0, '2026-10-30T15:00:00Z');
    await mockExam(3, '2026-10-30T12:00:00Z');
    await mockExam(0, '2026-10-31T12:00:00Z');
    for (const event of await events()) await project(event);
    expect(await rows()).toEqual([
      ['2026-10-30', 3, 0, 1, 0],
      ['2026-10-31', 0, 0, 1, 0],
    ]);
  });

  it('a redação conta no dia do envio pelo app e, sem essa data, no do recebimento', async () => {
    const essay = { userId, quotaPeriod: '2026-11', version: 1, createdAt: clock, updatedAt: clock, status: 'processing' as const, text: 'EXEMPLO' };
    await owner.insert(essays).values([
      { ...essay, id: randomUUID(), commandId: randomUUID(), submittedAt: new Date('2026-10-31T23:00:00Z') },
      { ...essay, id: randomUUID(), commandId: randomUUID() },
    ]);
    expect(await rebuildStudyDays(drizzleUnitOfWork(workerDb))).toBe(1);
    expect(await rows()).toEqual([
      ['2026-10-31', 0, 0, 0, 1],
      ['2026-11-02', 0, 0, 0, 1],
    ]);
  });

  it('a reconstrução dá o mesmo resultado, remove o que sobrou e não mistura alunos', async () => {
    const other = await newUser();
    await answer(0);
    await answer(1, undefined, other);
    await answer(2, undefined, other);
    for (const event of await events()) await project(event);
    const before = [await rows(), await rows(other)];
    expect(before).toEqual([[['2026-11-02', 1, 0, 0, 0]], [['2026-11-02', 2, 0, 0, 0]]]);

    await owner.insert(studyDaily).values({ userId, day: '2026-01-01', questions: 9, focusSeconds: 0, mockExams: 0, essays: 0, asOf: clock });
    expect(await rebuildStudyDays(drizzleUnitOfWork(workerDb))).toBe(2);
    expect([await rows(), await rows(other)]).toEqual(before);
  });

  it('a API não escreve na projeção', async () => {
    await expect(apiDb.insert(studyDaily).values({ userId, day: '2026-11-02', questions: 9, focusSeconds: 0, mockExams: 0, essays: 0, asOf: clock })).rejects.toThrow();
  });
});
