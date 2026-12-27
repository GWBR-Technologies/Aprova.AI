import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { Queue } from 'bullmq';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pino from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { makeSubmitEssayHandler } from '../../src/application/commands/submit-essay.handler.ts';
import { PermanentFailure } from '../../src/application/ports/queue.port.ts';
import { makeGetEssayHandler } from '../../src/application/queries/get-essay.handler.ts';
import { createDatabase, type Database } from '../../src/infrastructure/persistence/database.ts';
import { readStore } from '../../src/infrastructure/persistence/read-models.repository.ts';
import { drizzleUnitOfWork } from '../../src/infrastructure/persistence/unit-of-work.ts';
import { bullmqQueue } from '../../src/infrastructure/queue/bullmq.queue.adapter.ts';
import { createProducerConnection, createWorkerConnection } from '../../src/infrastructure/queue/connections.ts';
import { makeEssayCorrectionProcessor } from '../../src/workers/essay-correction/essay-correction.worker.ts';
import { makeProjectionsProcessor } from '../../src/workers/projections/projections.worker.ts';
import { relayOnce } from '../../src/workers/relay/outbox-relay.ts';
import { fakeEssayAi, testTranscription } from '../support/essay-ai.ts';
import { memoryEssayImages } from '../support/essay-images.ts';
import { seedEssayPrerequisites } from '../support/essay-seed.ts';
import { TEST_ESSAY_RULES } from '../support/memory-store.ts';

// Fluxo do §8.1 da arquitetura com Postgres e Redis reais e IA falsa. Usa TEST_DATABASE_URL e
// TEST_REDIS_URL, recria os esquemas e esvazia o Redis: use só instâncias descartáveis.
const dbUrl = process.env.TEST_DATABASE_URL;
const redisUrl = process.env.TEST_REDIS_URL;
const logger = pino({ level: 'silent' });

async function waitFor(check: () => Promise<boolean>, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Condição não atingida no tempo limite');
}

describe.skipIf(!dbUrl || !redisUrl)('ponta a ponta: envio e correção de redação', () => {
  let db: Database;
  let queue: ReturnType<typeof bullmqQueue>;
  let producer: ReturnType<typeof createProducerConnection>;

  beforeAll(async () => {
    db = createDatabase(dbUrl ?? '', 10);
    await db.execute(sql`DROP SCHEMA IF EXISTS "write" CASCADE`);
    await db.execute(sql`DROP SCHEMA IF EXISTS "read" CASCADE`);
    await db.execute(sql`DROP SCHEMA IF EXISTS "drizzle" CASCADE`);
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)) });
    producer = createProducerConnection(redisUrl ?? '', logger);
    // Sem fila offline, o produtor recusa comandos até conectar.
    await new Promise((resolve) => producer.once('ready', resolve));
    await producer.flushdb();
    queue = bullmqQueue({ producer, createWorkerConnection: () => createWorkerConnection(redisUrl ?? '', logger), logger });
  });

  afterAll(async () => {
    await queue?.port.close();
    await producer?.quit();
    await db?.$client.end();
  });

  it('Premium envia, recebe 202, o Worker corrige e GetEssay devolve completed', async () => {
    const uow = drizzleUnitOfWork(db);
    const userId = await uow.run((tx) => tx.users.findOrCreate('apple', randomUUID()));
    const themeId = await seedEssayPrerequisites(db, userId);
    const storage = memoryEssayImages();
    const essayId = randomUUID();
    storage.upload(userId, essayId, 2);

    const { accepted } = await makeSubmitEssayHandler({
      uow,
      images: storage.images,
      now: () => new Date(),
      newId: randomUUID,
      rules: TEST_ESSAY_RULES,
      maxImageBytes: 100,
    })(userId, {
      commandId: randomUUID(),
      issuedAt: new Date().toISOString(),
      payload: { essayId, themeId, pageCount: 2 },
    });
    expect(accepted.status).toBe('accepted');

    queue.port.consume('projections', makeProjectionsProcessor({ uow, logger }), { concurrency: 2 });
    queue.port.consume(
      'essay-correction',
      makeEssayCorrectionProcessor({
        uow,
        ai: fakeEssayAi({ resumo: 'ok' }),
        images: storage.images,
        transcription: testTranscription,
        logger,
        now: () => new Date(),
        newId: randomUUID,
        promptVersion: 'teste-v1',
        parseResult: (raw) => (typeof raw === 'object' && raw !== null ? { ...raw } : null),
        prices: { inputPerM: 1, cachedInputPerM: 0.05, outputPerM: 5 },
        timeoutMs: 5_000,
        maxInvalidOutputAttempts: 2,
      }),
      { concurrency: 1 },
    );

    const getEssay = makeGetEssayHandler({ reads: readStore(db) });
    const deadline = Date.now() + 20_000;
    let status = 'missing';
    while (Date.now() < deadline && status !== 'completed') {
      await relayOnce({ uow, queue: queue.port, now: () => new Date() });
      status = await getEssay(userId, essayId).then(
        (v) => v.status,
        () => 'missing',
      );
      await new Promise((r) => setTimeout(r, 200));
    }

    expect(status).toBe('completed');
    await expect(getEssay(userId, essayId)).resolves.toMatchObject({
      themeId,
      transcript: 'Texto de teste.',
      result: { resumo: 'ok' },
      failure: null,
    });
    await expect.poll(() => storage.objects.size).toBe(0);
  }, 30_000);

  it('republicar um job que falhou de vez o devolve à fila com as tentativas zeradas', async () => {
    const message = {
      eventId: randomUUID(),
      type: 'MockExamCompleted' as const,
      version: 1,
      occurredAt: new Date().toISOString(),
      aggregateId: randomUUID(),
      aggregateVersion: 1,
      correlationId: randomUUID(),
      causationId: randomUUID(),
      payload: { mockExamId: randomUUID(), userId: randomUUID() },
    };
    const jobId = `MockExamCompleted_${message.aggregateId}_${message.correlationId}`;
    let deliveries = 0;
    const consumer = queue.port.consume(
      'mock-exam-processing',
      async () => {
        deliveries += 1;
        throw new PermanentFailure('falha de teste');
      },
      { concurrency: 1 },
    );
    const raw = new Queue('mock-exam-processing', { connection: producer });

    await queue.port.publish('mock-exam-processing', message, { jobId });
    await waitFor(async () => (await raw.getJob(jobId))?.isFailed() ?? false);
    await queue.port.publish('mock-exam-processing', message, { jobId });
    await waitFor(async () => deliveries === 2 && ((await raw.getJob(jobId))?.isFailed() ?? false));

    expect(deliveries).toBe(2);
    await consumer.close();
    await raw.close();
  });

  it('publicação duplicada com o mesmo jobId é ignorada pelo BullMQ', async () => {
    const message = {
      eventId: randomUUID(),
      type: 'QuestionAnswered' as const,
      version: 1,
      occurredAt: new Date().toISOString(),
      aggregateId: randomUUID(),
      aggregateVersion: 1,
      correlationId: randomUUID(),
      causationId: randomUUID(),
      payload: { answerId: randomUUID(), userId: randomUUID() },
    };
    const jobId = `QuestionAnswered_${message.aggregateId}_${message.correlationId}`;
    await queue.port.publish('dead-letter', message, { jobId });
    await queue.port.publish('dead-letter', message, { jobId });

    const deadLetter = new Queue('dead-letter', { connection: producer });
    await expect(deadLetter.getWaitingCount()).resolves.toBe(1);
    await deadLetter.close();
  });
});
