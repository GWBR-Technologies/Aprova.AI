import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pino from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { makeRecordRoutineProgressHandler } from '../../src/application/commands/record-routine-progress.handler.ts';
import { makeSaveStudyScheduleHandler } from '../../src/application/commands/save-study-schedule.handler.ts';
import { makeUpdateStudyProfileHandler } from '../../src/application/commands/update-study-profile.handler.ts';
import type { DomainEvent } from '../../src/application/messages.ts';
import { makeGetFocusSummaryHandler } from '../../src/application/queries/get-focus-summary.handler.ts';
import { makeGetStudyProfileHandler } from '../../src/application/queries/get-study-profile.handler.ts';
import { makeGetStudyScheduleHandler } from '../../src/application/queries/get-study-schedule.handler.ts';
import { localDay } from '../../src/domain/study/local-day.ts';
import { createDatabase, type Database } from '../../src/infrastructure/persistence/database.ts';
import { studyReadStore } from '../../src/infrastructure/persistence/study-read-models.repository.ts';
import { drizzleUnitOfWork } from '../../src/infrastructure/persistence/unit-of-work.ts';
import { bullmqQueue } from '../../src/infrastructure/queue/bullmq.queue.adapter.ts';
import { createProducerConnection, createWorkerConnection } from '../../src/infrastructure/queue/connections.ts';
import { makeProjectionsProcessor } from '../../src/workers/projections/projections.worker.ts';
import { relayOnce } from '../../src/workers/relay/outbox-relay.ts';

import type { StudyBlock } from '@contracts/queries/get-study-schedule.query.ts';

// Perfil, cronograma e foco com Postgres e Redis reais. Usa TEST_DATABASE_URL e TEST_REDIS_URL,
// recria os esquemas e esvazia o Redis: use só instâncias descartáveis.
const dbUrl = process.env.TEST_DATABASE_URL;
const redisUrl = process.env.TEST_REDIS_URL;
const logger = pino({ level: 'silent' });

describe.skipIf(!dbUrl || !redisUrl)('integração de perfil, cronograma e foco', () => {
  let owner: Database;
  let apiDb: Database;
  let workerDb: Database;
  let userId: string;
  const now = () => new Date();

  // SET ROLE por conexão: a API e os Workers rodam com o menor privilégio da migração 0001.
  const asRole = (role: 'aprova_api' | 'aprova_worker') => {
    const url = new URL(dbUrl ?? '');
    url.searchParams.set('options', `-c role=${role}`);
    return createDatabase(url.toString(), 5);
  };

  beforeAll(async () => {
    owner = createDatabase(dbUrl ?? '', 2);
    await owner.execute(sql`DROP SCHEMA IF EXISTS "write" CASCADE`);
    await owner.execute(sql`DROP SCHEMA IF EXISTS "read" CASCADE`);
    await owner.execute(sql`DROP SCHEMA IF EXISTS "drizzle" CASCADE`);
    await migrate(owner, { migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)) });
    apiDb = asRole('aprova_api');
    workerDb = asRole('aprova_worker');
  });

  afterAll(async () => {
    await Promise.all([apiDb?.$client.end(), workerDb?.$client.end(), owner?.$client.end()]);
  });

  beforeEach(async () => {
    userId = await drizzleUnitOfWork(apiDb).run((tx) => tx.users.findOrCreate('google', randomUUID()));
  });

  const deps = () => ({ uow: drizzleUnitOfWork(apiDb), now, newId: randomUUID });
  const command = <P>(payload: P, commandId = randomUUID()) => ({ commandId, issuedAt: now().toISOString(), payload });
  const block = (title: string): StudyBlock => ({ blockId: randomUUID(), title, startTime: '19:00', durationMinutes: 45, weekdays: [1, 4], exam: 'enem' });

  /** Eventos do aluno, na ordem do outbox. */
  const events = async (): Promise<DomainEvent[]> => {
    const { rows } = await owner.execute<{ envelope: DomainEvent }>(
      sql`SELECT envelope FROM "write".outbox WHERE envelope->'payload'->>'userId' = ${userId} ORDER BY id`,
    );
    return rows.map((r) => r.envelope);
  };
  const project = (message: DomainEvent) =>
    makeProjectionsProcessor({ uow: drizzleUnitOfWork(workerDb), logger })({ jobId: 'j', message, attemptsMade: 0, maxAttempts: 5 });

  it('atualizações parciais simultâneas não perdem campos nem versões', async () => {
    const update = makeUpdateStudyProfileHandler(deps());
    await Promise.all([
      update(userId, command({ targetExam: 'fuvest' as const })),
      update(userId, command({ scoreGoals: { enem: 750 } })),
      update(userId, command({ scoreGoals: { fuvest: 640 } })),
      update(userId, command({ examHorizon: 'undecided' as const, pushEnabled: false })),
    ]);
    const all = await events();
    expect(all.map((e) => e.aggregateVersion).sort()).toEqual([1, 2, 3, 4]);

    for (const event of all) await project(event);
    const view = await makeGetStudyProfileHandler({ reads: studyReadStore(apiDb), now })(userId);
    expect(view).toMatchObject({
      targetExam: 'fuvest',
      examHorizon: 'undecided',
      scoreGoals: { enem: 750, fuvest: 640, unicamp: null },
      pushEnabled: false,
      dailyReminderEnabled: null,
    });
    expect(view.examHorizonSetAt).not.toBeNull();
  });

  it('dois salvamentos simultâneos do cronograma não misturam blocos', async () => {
    const save = makeSaveStudyScheduleHandler(deps());
    const [a, b] = [
      { weekdays: [1 as const], blocks: [block('A1'), block('A2')] },
      { weekdays: [2 as const], blocks: [block('B1'), block('B2'), block('B3')] },
    ];
    await Promise.all([save(userId, command(a)), save(userId, command(b))]);
    for (const event of await events()) await project(event);

    const view = await makeGetStudyScheduleHandler({ reads: studyReadStore(apiDb), now })(userId);
    expect([a, b]).toContainEqual({ weekdays: view.weekdays, blocks: view.blocks });
  });

  it('uma falha no meio do comando desfaz o cronograma e o evento', async () => {
    const save = makeSaveStudyScheduleHandler(deps());
    const saved = { weekdays: [1 as const], blocks: [block('A')] };
    await save(userId, command(saved));
    const broken = makeSaveStudyScheduleHandler({ ...deps(), newId: () => 'não é uuid' });
    await expect(broken(userId, command({ weekdays: [], blocks: [] }))).rejects.toThrow();

    const current = await drizzleUnitOfWork(apiDb).run((tx) => tx.studySchedules.find(userId));
    expect(current).toEqual({ userId, version: 1, ...saved });
    expect(await events()).toHaveLength(1);
  });

  it('entregas simultâneas e repetidas somam cada sessão de foco uma única vez', async () => {
    const record = makeRecordRoutineProgressHandler(deps());
    const session = { method: 'pomodoro' as const, startedAt: now().toISOString(), focusSeconds: 1500, breakSeconds: 300, completed: true };
    const repeated = command(session);
    await Promise.all([record(userId, repeated), record(userId, repeated), record(userId, command({ ...session, focusSeconds: 600, completed: false }))]);
    const all = await events();
    expect(all).toHaveLength(2);

    await Promise.all([...all, ...all, ...all].map(project));
    const summary = await makeGetFocusSummaryHandler({ reads: studyReadStore(apiDb), now, dayOf: () => localDay(new Date(session.startedAt)) })(userId);
    expect(summary.total).toEqual({ sessions: 2, completedSessions: 1, focusSeconds: 2100, longestFocusSeconds: 1500 });
  });

  it('do 202 à consulta, passando pelo relay e pela fila real', async () => {
    const producer = createProducerConnection(redisUrl ?? '', logger);
    await new Promise((resolve) => producer.once('ready', resolve));
    await producer.flushdb();
    const queue = bullmqQueue({ producer, createWorkerConnection: () => createWorkerConnection(redisUrl ?? '', logger), logger });
    try {
      queue.port.consume('projections', makeProjectionsProcessor({ uow: drizzleUnitOfWork(workerDb), logger }), { concurrency: 5 });
      await makeUpdateStudyProfileHandler(deps())(userId, command({ targetExam: 'unicamp' as const }));
      await makeSaveStudyScheduleHandler(deps())(userId, command({ weekdays: [3 as const], blocks: [block('A')] }));
      await makeRecordRoutineProgressHandler(deps())(
        userId,
        command({ method: '52-17' as const, startedAt: now().toISOString(), focusSeconds: 3120, breakSeconds: 1020, completed: true }),
      );
      const reads = studyReadStore(apiDb);
      const today = localDay(now());
      await relayOnce({ uow: drizzleUnitOfWork(apiDb), queue: queue.port, now });
      await expect
        .poll(
          async () => [
            (await reads.profile(userId))?.targetExam,
            (await reads.schedule(userId))?.weekdays,
            (await reads.focusDay(userId, today)).map((r) => [r.method, r.focusSeconds]),
          ],
          { timeout: 10_000 },
        )
        .toEqual(['unicamp', [3], [['52-17', 3120]]]);
    } finally {
      await queue.port.close();
      await producer.quit();
    }
  }, 20_000);

  it('os papéis restritos só fazem o necessário nas tabelas novas', async () => {
    await expect(apiDb.execute(sql`DELETE FROM "read".focus_daily`)).rejects.toMatchObject({ cause: { code: '42501' } });
    await expect(workerDb.execute(sql`DELETE FROM "write".study_schedule_blocks`)).rejects.toMatchObject({ cause: { code: '42501' } });
  });
});
