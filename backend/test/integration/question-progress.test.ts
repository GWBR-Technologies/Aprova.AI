import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pino from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { makeAnswerQuestionHandler } from '../../src/application/commands/answer-question.handler.ts';
import { makeCompleteMockExamHandler } from '../../src/application/commands/complete-mock-exam.handler.ts';
import type { DomainEvent, OutboxMessage } from '../../src/application/messages.ts';
import { makeGetPerformanceSummaryHandler } from '../../src/application/queries/get-performance-summary.handler.ts';
import { makeGetQuestionProgressHandler } from '../../src/application/queries/get-question-progress.handler.ts';
import { localDay } from '../../src/domain/study/local-day.ts';
import { createDatabase, type Database } from '../../src/infrastructure/persistence/database.ts';
import { performanceReadStore } from '../../src/infrastructure/persistence/performance.repository.ts';
import { questionProgressReadStore } from '../../src/infrastructure/persistence/question-progress.repository.ts';
import { answerKeys, examPapers, questionProgress, questions } from '../../src/infrastructure/persistence/schema-content.ts';
import { focusDaily } from '../../src/infrastructure/persistence/schema-study.ts';
import { essayView, outbox } from '../../src/infrastructure/persistence/schema.ts';
import { drizzleUnitOfWork } from '../../src/infrastructure/persistence/unit-of-work.ts';
import { makeMockExamProcessor } from '../../src/workers/mock-exam-processing/mock-exam-processing.worker.ts';
import { makeProjectionsProcessor } from '../../src/workers/projections/projections.worker.ts';
import { examplePaper, exampleQuestion, type StoredQuestion } from '../support/content-memory-store.ts';
import { answerTo, mockExamOf } from '../support/exam-commands.ts';

import type { EssayResult } from '@contracts/queries/essay-result.ts';
import type { OptionId } from '@contracts/queries/get-exam-paper-questions.query.ts';

// Postgres real, com os papéis restritos da API e dos Workers. Recria os esquemas: use só uma
// instância descartável em TEST_DATABASE_URL. Todas as questões são inventadas.
const dbUrl = process.env.TEST_DATABASE_URL;
const logger = pino({ level: 'silent' });
const DAY_MS = 24 * 60 * 60 * 1000;

describe.skipIf(!dbUrl)('integração do progresso das questões e do desempenho', () => {
  let owner: Database;
  let apiDb: Database;
  let workerDb: Database;
  let userId: string;
  let paperId: string;
  let first: StoredQuestion;
  let second: StoredQuestion;
  const now = () => new Date();
  const daysAgo = (n: number) => new Date(Date.now() - n * DAY_MS);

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
    await owner.execute(sql`TRUNCATE write.users, write.exam_papers, write.mock_exams, write.outbox, read.exam_paper_view, read.question_view, read.question_progress, read.mock_exam_view, read.essay_view, read.focus_daily CASCADE`);
    userId = await drizzleUnitOfWork(apiDb).run((tx) => tx.users.findOrCreate('google', randomUUID()));
    const { version: contentVersion, aggregateVersion: version, ...paper } = examplePaper({ questionCount: 2 });
    paperId = paper.id;
    [first, second] = [exampleQuestion(paperId, 1, { subject: 'EXEMPLO 1' }), exampleQuestion(paperId, 2, { area: 'natureza' })];
    await owner.insert(examPapers).values({ ...paper, contentVersion, version, booklet: 'EXEMPLO', retrievedAt: now(), updatedAt: now() });
    await owner.insert(questions).values([first, second]);
    await owner.insert(answerKeys).values([first, second].map((q) => keyOf(q.id, 1, 'B')));
    await publish({});
  });

  const keyOf = (questionId: string, version: number, correctOption: OptionId | null) =>
    ({ questionId, version, correctOption, officialStatus: 'final', sourceUrl: 'https://exemplo.invalid/gabarito', createdAt: now() }) as const;
  const project = (message: OutboxMessage) =>
    makeProjectionsProcessor({ uow: drizzleUnitOfWork(workerDb), logger })({ jobId: 'j', message, attemptsMade: 0, maxAttempts: 5 });

  /** Muda a linha da prova e entrega o evento da versão nova. */
  async function publish(change: { status?: 'withdrawn' }) {
    const [row] = await owner.update(examPapers).set({ ...change, version: sql`${examPapers.version} + 1` }).where(eq(examPapers.id, paperId)).returning({ version: examPapers.version });
    const type = change.status ? 'ExamPaperWithdrawn' : 'ExamPaperPublished';
    const ids = { eventId: randomUUID(), correlationId: randomUUID(), causationId: randomUUID() };
    await project({ ...ids, type, version: 1, occurredAt: now().toISOString(), aggregateId: paperId, aggregateVersion: row?.version ?? 0, payload: { paperId } });
  }

  const deps = () => ({ uow: drizzleUnitOfWork(apiDb), now, newId: randomUUID });
  const answer = (questionId: string, selectedOption: OptionId, at: Date, user = userId) =>
    makeAnswerQuestionHandler(deps())(user, { commandId: randomUUID(), issuedAt: at.toISOString(), payload: answerTo(questionId, { selectedOption }) });
  const events = async () => (await owner.select({ envelope: outbox.envelope }).from(outbox).orderBy(outbox.id)).map((r) => r.envelope as DomainEvent);
  const rows = () => owner.select().from(questionProgress).orderBy(questionProgress.userId, questionProgress.questionId);
  const withoutDates = async () => (await rows()).map((row) => ({ ...row, asOf: null }));
  const progress = () => makeGetQuestionProgressHandler({ reads: questionProgressReadStore(apiDb), now })(userId, {});
  const performance = () => makeGetPerformanceSummaryHandler({ reads: performanceReadStore(apiDb), now, dayOf: localDay })(userId);

  /** Conclui e corrige um simulado feito em `at`. */
  async function mockExam(answers: { questionId: string; selectedOption: OptionId | null }[], at: Date) {
    const payload = mockExamOf(paperId, { startedAt: at.toISOString(), finishedAt: at.toISOString(), answers });
    await makeCompleteMockExamHandler(deps())(userId, { commandId: randomUUID(), issuedAt: at.toISOString(), payload });
    const completed = (await events()).at(-1);
    if (!completed) throw new Error('evento de conclusão ausente');
    await makeMockExamProcessor({ uow: drizzleUnitOfWork(workerDb), logger, now, newId: randomUUID })({ jobId: 'j', message: completed, attemptsMade: 0, maxAttempts: 5 });
    return payload.mockExamId;
  }

  it('entregas simultâneas, repetidas e fora de ordem chegam ao mesmo estado', async () => {
    await answer(first.id, 'A', daysAgo(9));
    await answer(first.id, 'B', daysAgo(8));
    await answer(first.id, 'B', daysAgo(5));
    await answer(second.id, 'C', daysAgo(1));
    await mockExam([{ questionId: first.id, selectedOption: 'B' }, { questionId: second.id, selectedOption: null }], daysAgo(7));
    const all = await events();
    await Promise.all([...all, ...all.toReversed(), ...all].map(project));

    // Errou há 9 dias, acertou na data (8), antes da data (7, no simulado) e na data de novo (5).
    const dueOn = localDay(new Date(daysAgo(5).getTime() + 7 * DAY_MS));
    const { items } = await progress();
    expect(items).toHaveLength(2);
    expect(items.find((i) => i.questionId === first.id)).toMatchObject({ selectedOption: 'B', review: { streak: 2, timesWrong: 1, dueOn } });
    expect(items.find((i) => i.questionId === second.id)).toMatchObject({ selectedOption: 'C', review: { streak: 0, timesWrong: 1, dueOn: localDay(now()) } });
    expect((await performance()).reviewDueCount).toBe(1);
  });

  it('gabarito novo refaz as respostas de todos, e questão anulada deixa de contar', async () => {
    const other = await drizzleUnitOfWork(apiDb).run((tx) => tx.users.findOrCreate('google', randomUUID()));
    await answer(first.id, 'A', daysAgo(2));
    await answer(first.id, 'B', daysAgo(2), other);
    for (const event of await events()) await project(event);

    await owner.insert(answerKeys).values(keyOf(first.id, 2, 'A'));
    await owner.update(questions).set({ subject: 'EXEMPLO 2' }).where(eq(questions.id, first.id));
    await publish({});
    const byUser = Object.fromEntries((await rows()).map((r) => [r.userId, r]));
    expect(byUser[userId]).toMatchObject({ correct: true, timesWrong: 0, dueOn: null, subject: 'EXEMPLO 2', answerKeyVersion: 2 });
    expect(byUser[other]).toMatchObject({ correct: false, timesWrong: 1, subject: 'EXEMPLO 2', answerKeyVersion: 2 });

    await owner.insert(answerKeys).values(keyOf(first.id, 3, null));
    await publish({});
    expect((await performance()).questions.total).toEqual({ answered: 0, correct: 0 });
    expect((await progress()).items).toMatchObject([{ questionId: first.id, review: null }]);
  });

  it('a prova retirada continua no desempenho, mas não na revisão que vence', async () => {
    await answer(first.id, 'A', daysAgo(2));
    await answer(second.id, 'B', daysAgo(2));
    for (const event of await events()) await project(event);
    expect(await performance()).toMatchObject({ reviewDueCount: 1, questions: { bySubject: [{ subject: 'EXEMPLO 1', answered: 1, correct: 0 }] } });

    await publish({ status: 'withdrawn' });
    const view = await performance();
    expect(view).toMatchObject({ reviewDueCount: 0, questions: { total: { answered: 2, correct: 1 } } });
    expect(view.questions.byArea).toContainEqual({ area: 'natureza', answered: 1, correct: 1 });
  });

  it('o comando de reconstrução inclui o que foi respondido antes da projeção', async () => {
    await answer(first.id, 'A', daysAgo(3));
    await answer(second.id, 'B', daysAgo(3));
    await mockExam([{ questionId: second.id, selectedOption: 'A' }], daysAgo(1));
    for (const event of await events()) await project(event);
    const projected = await withoutDates();
    expect(projected).toHaveLength(2);

    await owner.delete(questionProgress);
    const script = fileURLToPath(new URL('../../src/bootstrap/question-progress.ts', import.meta.url));
    const run = (...args: string[]) =>
      new Promise<{ code: number; output: string }>((resolve) => {
        execFile(process.execPath, [script, ...args], { env: { DATABASE_URL: dbUrl } }, (error, stdout, stderr) => {
          resolve({ code: error ? Number(error.code) : 0, output: stdout + stderr });
        });
      });
    expect(await run()).toMatchObject({ code: 1, output: expect.stringContaining('Uso:') });
    expect(await run('--database', 'outro')).toMatchObject({ code: 1, output: expect.stringContaining('e não "outro"') });
    expect(await rows()).toEqual([]);
    const database = new URL(dbUrl ?? '').pathname.slice(1);
    expect(await run('--database', database)).toEqual({ code: 0, output: 'Alunos com respostas, refeitos: 1. Com dias de estudo: 1\n' });
    expect(await withoutDates()).toEqual(projected);
  });

  it('junta simulados, redações e foco, e não mistura alunos', async () => {
    const mockExamId = await mockExam([{ questionId: first.id, selectedOption: 'B' }], daysAgo(1));
    for (const event of await events()) await project(event);
    const result = (id: EssayResult['rubric']['id'], zeroReason: EssayResult['zeroReason'] = null): EssayResult => ({
      rubric: { id, version: 1 },
      total: id === 'enem' ? 600 : null,
      maxTotal: null,
      criteria: [],
      strongestCriterionId: null,
      weakestCriterionId: null,
      comments: [],
      zeroReason,
    });
    const essay = (n: number, graded: EssayResult | null, user = userId) => ({
      essayId: randomUUID(),
      userId: user,
      status: graded ? ('completed' as const) : ('processing' as const),
      result: graded,
      aggregateVersion: 1,
      createdAt: daysAgo(n),
      asOf: daysAgo(n),
    });
    const enem = Array.from({ length: 12 }, (_, n) => essay(n + 1, result('enem')));
    await owner.insert(essayView).values([...enem, essay(30, result('fuvest')), essay(0, result('enem', 'TOO_SHORT')), essay(0, null), essay(0, result('enem'), randomUUID())]);
    const focus = { sessions: 1, completedSessions: 1, focusSeconds: 60, longestFocusSeconds: 60, asOf: daysAgo(1) };
    const today = localDay(now());
    await owner.insert(focusDaily).values([
      { ...focus, userId, day: today, method: 'pomodoro' },
      { ...focus, userId, day: today, method: 'flowtime' },
      { ...focus, userId, day: localDay(daysAgo(20)), method: 'flowtime' },
      { ...focus, userId, day: localDay(daysAgo(40)), method: 'flowtime' },
      { ...focus, userId: randomUUID(), day: today, method: 'flowtime' },
    ]);

    const view = await performance();
    expect(view.mockExams).toMatchObject({ completed: 1, recent: [{ mockExamId, exam: 'enem', year: 2020, stage: 'EXEMPLO', correct: 1, total: 2 }] });
    expect(view.essays.corrected).toBe(13);
    expect(view.essays.byRubric.map((r) => [r.rubricId, r.recent.length])).toEqual([['enem', 10], ['fuvest', 1]]);
    expect(view.essays.byRubric[0]?.recent[0]).toEqual({ essayId: enem[0]?.essayId, total: 600, criteria: [], createdAt: enem[0]?.createdAt.toISOString() });
    expect(view.focus.last30DaysSeconds).toBe(180);
    expect(view.focus.days.at(-1)).toEqual({ date: today, focusSeconds: 120, sessions: 2 });
    expect(Date.parse(view.asOf)).toBeGreaterThan(daysAgo(0.5).getTime());
  });
});
