import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pino from 'pino';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { makeLoginHandler } from '../../src/application/auth/login.handler.ts';
import { makeRefreshHandler } from '../../src/application/auth/refresh.handler.ts';
import { makeReceiveBillingNoticeHandler } from '../../src/application/billing/receive-billing-notice.handler.ts';
import { reconcileSubscriptions } from '../../src/application/billing/reconcile-subscriptions.ts';
import { makeSyncSubscriptionHandler } from '../../src/application/billing/sync-subscription.handler.ts';
import { makeCompleteMockExamHandler } from '../../src/application/commands/complete-mock-exam.handler.ts';
import { makeRecordConsentHandler } from '../../src/application/commands/record-consent.handler.ts';
import { makeRefreshEntitlementsHandler } from '../../src/application/commands/refresh-entitlements.handler.ts';
import { makeRegisterPushTokenHandler } from '../../src/application/commands/register-push-token.handler.ts';
import { makeRequestAccountDeletionHandler } from '../../src/application/commands/request-account-deletion.handler.ts';
import { makeSubmitEssayHandler } from '../../src/application/commands/submit-essay.handler.ts';
import { RefreshLimitReached } from '../../src/application/errors.ts';
import type { AccessTokenPort } from '../../src/application/ports/auth.port.ts';
import { makeGetEntitlementsHandler } from '../../src/application/queries/get-entitlements.handler.ts';
import { makeGetEssayHandler } from '../../src/application/queries/get-essay.handler.ts';
import { makeGetMockExamResultHandler } from '../../src/application/queries/get-mock-exam-result.handler.ts';
import { unconfiguredAccessRevocation } from '../../src/infrastructure/auth/unconfigured.access-revocation.adapter.ts';
import { createDatabase, type Database } from '../../src/infrastructure/persistence/database.ts';
import { entitlementRepository } from '../../src/infrastructure/persistence/entitlement.repository.ts';
import { aiUsageRepository } from '../../src/infrastructure/persistence/essay.repository.ts';
import { outboxPendingStats } from '../../src/infrastructure/persistence/outbox.repository.ts';
import { readStore } from '../../src/infrastructure/persistence/read-models.repository.ts';
import { outbox, subscriptions } from '../../src/infrastructure/persistence/schema.ts';
import { answerKeys, examPapers, questions } from '../../src/infrastructure/persistence/schema-content.ts';
import { subscriptionRepository } from '../../src/infrastructure/persistence/subscription.repository.ts';
import { drizzleUnitOfWork } from '../../src/infrastructure/persistence/unit-of-work.ts';
import { bullmqQueue } from '../../src/infrastructure/queue/bullmq.queue.adapter.ts';
import { createProducerConnection, createWorkerConnection } from '../../src/infrastructure/queue/connections.ts';
import { makeAccountDeletionProcessor } from '../../src/workers/account-deletion/account-deletion.worker.ts';
import { makeBillingProcessor } from '../../src/workers/billing/billing.worker.ts';
import { makeEssayCorrectionProcessor } from '../../src/workers/essay-correction/essay-correction.worker.ts';
import { makeMockExamProcessor } from '../../src/workers/mock-exam-processing/mock-exam-processing.worker.ts';
import { makeNotificationsProcessor } from '../../src/workers/notifications/notifications.worker.ts';
import { makeProjectionsProcessor } from '../../src/workers/projections/projections.worker.ts';
import { relayOnce } from '../../src/workers/relay/outbox-relay.ts';
import { deliveryOf } from '../support/account-deletion.ts';
import { examplePaper, exampleQuestion } from '../support/content-memory-store.ts';
import { fakeEssayAi, testCorrection, testTranscription } from '../support/essay-ai.ts';
import { memoryEssayImages } from '../support/essay-images.ts';
import { seedEssayPrerequisites } from '../support/essay-seed.ts';
import { mockExamOf } from '../support/exam-commands.ts';
import { TEST_CONSENT_VERSION, TEST_ESSAY_RULES } from '../support/memory-store.ts';
import { remoteSubscription, startRevenueCat } from '../support/revenuecat-server.ts';

import type { MockExamView } from '@contracts/queries/get-mock-exam-result.query.ts';

// Roda a API, o relay e os Workers com logins restritos, como em produção: a API e o relay no grupo
// aprova_api e os Workers no grupo aprova_worker (migração 0001). Os outros testes de integração
// usam o dono do banco e não pegariam uma permissão faltando. Exige TEST_DATABASE_URL com um papel
// que possa criar papéis (o superusuário do contêiner descartável) e TEST_REDIS_URL.
const dbUrl = process.env.TEST_DATABASE_URL;
const redisUrl = process.env.TEST_REDIS_URL;
const logger = pino({ level: 'silent' });
const WAIT = { timeout: 10_000, interval: 50 };

type Group = 'aprova_api' | 'aprova_worker';

/** Cria (ou reaproveita) um login no grupo, como faz infra/scripts/create-db-logins.sh. */
async function loginInGroup(admin: Database, group: Group): Promise<Database> {
  // Nomes fixos e senha hexadecimal: nada vindo de fora entra no SQL montado.
  const login = `${group}_teste_login`;
  const password = randomBytes(16).toString('hex');
  await admin.execute(
    sql.raw(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${login}') THEN CREATE ROLE ${login} LOGIN; END IF; END $$`),
  );
  await admin.execute(sql.raw(`ALTER ROLE ${login} PASSWORD '${password}'`));
  await admin.execute(sql.raw(`GRANT ${group} TO ${login}`));
  const url = new URL(dbUrl ?? '');
  url.username = login;
  url.password = password;
  return createDatabase(url.toString(), 5);
}

describe.skipIf(!dbUrl || !redisUrl)('papéis de banco: API, relay e Workers com logins restritos', () => {
  let admin: Database;
  let apiDb: Database;
  let workerDb: Database;
  let queue: ReturnType<typeof bullmqQueue>;
  let producer: ReturnType<typeof createProducerConnection>;
  const now = () => new Date();

  beforeAll(async () => {
    admin = createDatabase(dbUrl ?? '', 2);
    await admin.execute(sql`DROP SCHEMA IF EXISTS "write" CASCADE`);
    await admin.execute(sql`DROP SCHEMA IF EXISTS "read" CASCADE`);
    await admin.execute(sql`DROP SCHEMA IF EXISTS "drizzle" CASCADE`);
    await migrate(admin, { migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)) });
    apiDb = await loginInGroup(admin, 'aprova_api');
    workerDb = await loginInGroup(admin, 'aprova_worker');

    producer = createProducerConnection(redisUrl ?? '', logger);
    await new Promise((resolve) => producer.once('ready', resolve));
    await producer.flushdb();
    queue = bullmqQueue({ producer, createWorkerConnection: () => createWorkerConnection(redisUrl ?? '', logger), logger });
  });

  afterAll(async () => {
    await queue?.port.close();
    await producer?.quit();
    await Promise.all([apiDb?.$client.end(), workerDb?.$client.end()]);
    await admin?.$client.end();
  });

  it('login, refresh, comandos, relay, Workers e consultas funcionam cada um com o seu papel', async () => {
    const apiUow = drizzleUnitOfWork(apiDb);
    const workerUow = drizzleUnitOfWork(workerDb);
    const accessTokens: AccessTokenPort = {
      issue: async (userId, at) => ({ token: `token-${userId}`, expiresAt: new Date(at.getTime() + 60_000) }),
      verify: async () => null,
    };

    // Autenticação (API): cria o usuário e gira o refresh token, com bloqueio de linha.
    const login = makeLoginHandler({
      uow: apiUow,
      identity: { verify: async () => `sub-${randomUUID()}` },
      accessTokens,
      now,
      newId: randomUUID,
      refreshTtlMs: 60_000,
    });
    const tokens = await login({ provider: 'google', idToken: 'qualquer' });
    const rotated = await makeRefreshHandler({ uow: apiUow, accessTokens, now, refreshTtlMs: 60_000 })({ refreshToken: tokens.refreshToken });
    expect(rotated.refreshToken).not.toBe(tokens.refreshToken);
    const userId = tokens.accessToken.replace('token-', '');

    // O plano e os temas vêm de fora da API; aqui o dono do banco os grava, com um primeiro aceite da IA.
    const themeId = await seedEssayPrerequisites(admin, userId);

    // O acervo é gravado pela carga do operador, fora da API; aqui também pelo dono do banco.
    const { version: contentVersion, ...paper } = examplePaper();
    const question = exampleQuestion(paper.id, 1);
    await admin.insert(examPapers).values({ ...paper, contentVersion, booklet: 'EXEMPLO', retrievedAt: now(), updatedAt: now() });
    await admin.insert(questions).values(question);
    await admin.insert(answerKeys).values({
      ...{ questionId: question.id, version: 1, correctOption: question.correctOption },
      ...{ officialStatus: 'final', sourceUrl: question.sourceUrl, createdAt: now() },
    });

    // Comandos (API).
    const essayId = randomUUID();
    const mockExamId = randomUUID();
    const consent = await makeRecordConsentHandler({ uow: apiUow, now, versions: { essay_ai: TEST_CONSENT_VERSION } })(userId, {
      commandId: randomUUID(),
      issuedAt: now().toISOString(),
      payload: { purpose: 'essay_ai', version: TEST_CONSENT_VERSION, granted: true },
    });
    expect(consent.replayed).toBe(false);
    const storage = memoryEssayImages();
    storage.upload(userId, essayId);
    const submitted = await makeSubmitEssayHandler({
      uow: apiUow,
      images: storage.images,
      now,
      newId: randomUUID,
      rules: TEST_ESSAY_RULES,
      maxImageBytes: 100,
    })(userId, {
      commandId: randomUUID(),
      issuedAt: now().toISOString(),
      payload: { essayId, themeId, pageCount: 1 },
    });
    expect(submitted.accepted.status).toBe('accepted');
    await makeCompleteMockExamHandler({ uow: apiUow, now, newId: randomUUID })(userId, {
      commandId: randomUUID(),
      issuedAt: now().toISOString(),
      payload: mockExamOf(paper.id, { mockExamId, answers: [{ questionId: question.id, selectedOption: 'B' }] }),
    });

    const token = `ExponentPushToken[${randomUUID()}]`;
    await makeRegisterPushTokenHandler({ uow: apiUow, now })(userId, { commandId: randomUUID(), issuedAt: now().toISOString(), payload: { token } });

    // Workers (aprova_worker): correção com IA falsa, projeções e avisos. O serviço de push falso
    // responde que o aparelho saiu do ar, o que exige apagar o token com o papel do Worker.
    const notified: string[] = [];
    queue.port.consume(
      'notifications',
      makeNotificationsProcessor({
        uow: workerUow,
        push: {
          send: async (tokens, notice) => {
            notified.push(`${notice.type}:${notice.aggregateId}:${tokens.join()}`);
            return tokens.map(() => 'invalid-token');
          },
        },
        logger,
        now,
        newId: randomUUID,
      }),
      { concurrency: 1 },
    );
    queue.port.consume('mock-exam-processing', makeMockExamProcessor({ uow: workerUow, logger, now, newId: randomUUID }), { concurrency: 1 });
    queue.port.consume('projections', makeProjectionsProcessor({ uow: workerUow, logger }), { concurrency: 2 });
    queue.port.consume(
      'essay-correction',
      makeEssayCorrectionProcessor({
        uow: workerUow,
        ai: fakeEssayAi(),
        images: storage.images,
        transcription: testTranscription,
        logger,
        now,
        newId: randomUUID,
        correction: testCorrection,
        prices: { inputPerM: 1, cachedInputPerM: 0.05, outputPerM: 5 },
        timeoutMs: 5_000,
        maxInvalidOutputAttempts: 2,
      }),
      { concurrency: 1 },
    );

    // Relay (aprova_api) e consultas (API) até a redação aparecer corrigida.
    const reads = readStore(apiDb);
    const getEssay = makeGetEssayHandler({ reads });
    const getMockExam = makeGetMockExamResultHandler({ reads });
    const deadline = Date.now() + 20_000;
    let essayStatus = 'missing';
    let mockExam: MockExamView | null = null;
    while (Date.now() < deadline && (essayStatus !== 'completed' || mockExam?.status !== 'completed' || notified.length === 0)) {
      await relayOnce({ uow: apiUow, queue: queue.port, now });
      essayStatus = await getEssay(userId, essayId).then(
        (v) => v.status,
        () => 'missing',
      );
      mockExam = await getMockExam(userId, mockExamId).catch(() => null);
      await new Promise((r) => setTimeout(r, 200));
    }
    expect(essayStatus).toBe('completed');
    expect(mockExam).toMatchObject({ status: 'completed', result: { correct: 1, total: 1 } });
    // O primeiro aviso, seja qual for, apaga o token; o outro já não tem para onde ir.
    expect([`EssayCorrected:${essayId}:${token}`, `MockExamProcessed:${mockExamId}:${token}`]).toContain(notified[0]);
    await expect.poll(() => apiUow.run((tx) => tx.pushTokens.listByUser(userId))).toEqual([]);

    // Exceção do §14: GetEntitlements lê o write store com o papel da API.
    const view = await makeGetEntitlementsHandler({ entitlements: entitlementRepository(apiDb), subscriptions: subscriptionRepository(apiDb), now, monthlyLimit: 5 })(userId);
    expect(view.essayQuota?.used).toBe(1);

    // Manutenção do relay e métricas: reconciliador, limpeza do outbox, outbox pendente e custo da IA.
    await apiUow.run((tx) => tx.outbox.requeueStalled(new Date(0)));
    await apiUow.run((tx) => tx.outbox.deletePublishedBefore(new Date(0)));
    await expect(outboxPendingStats(apiDb, now())).resolves.toBeDefined();
    await expect(aiUsageRepository(workerDb).costSince(new Date(0))).resolves.toBeGreaterThan(0);
  }, 30_000);

  it('cada papel só tem o acesso de que precisa', async () => {
    // O Drizzle embrulha o erro do Postgres; 42501 é insufficient_privilege (inclui "must be owner").
    const denied = { cause: { code: '42501' } };
    // A API só lê o read store; quem grava as projeções são os Workers.
    await expect(apiDb.execute(sql`DELETE FROM "read"."essay_view"`)).rejects.toMatchObject(denied);
    // Os Workers não apagam no write store (a limpeza do outbox é do relay).
    await expect(workerDb.execute(sql`DELETE FROM "write"."outbox"`)).rejects.toMatchObject(denied);
    // O histórico de consentimento só recebe inserções.
    for (const db of [apiDb, workerDb]) await expect(db.execute(sql`UPDATE "write"."consents" SET granted = true`)).rejects.toMatchObject(denied);
    // Nenhum dos dois altera o esquema.
    await expect(apiDb.execute(sql`CREATE TABLE "write"."intrusa" (id int)`)).rejects.toMatchObject(denied);
    await expect(workerDb.execute(sql`DROP TABLE "write"."essays"`)).rejects.toMatchObject(denied);
  });

  it('da compra ao vencimento: aviso, relay, Worker, conciliação e exclusão no provedor, cada um com o seu papel', async () => {
    const revenueCat = await startRevenueCat();
    try {
      const apiUow = drizzleUnitOfWork(apiDb);
      const workerUow = drizzleUnitOfWork(workerDb);
      const provider = revenueCat.provider(now);
      const sync = makeSyncSubscriptionHandler({ uow: workerUow, provider, now, acceptsTestPurchases: () => false });
      const consumer = queue.port.consume('billing', makeBillingProcessor({ uow: workerUow, sync, logger, now, newId: randomUUID }), { concurrency: 1 });
      const relay = () => relayOnce({ uow: apiUow, queue: queue.port, now });
      const view = makeGetEntitlementsHandler({ entitlements: entitlementRepository(apiDb), subscriptions: subscriptionRepository(apiDb), now, monthlyLimit: 5 });
      const userId = await apiUow.run((tx) => tx.users.findOrCreate('google', randomUUID()));
      const DAY = 24 * 60 * 60_000;
      const bought = (change: Record<string, unknown> = {}) => {
        const ends = Date.now() + 30 * DAY;
        revenueCat.customers.set(userId, [remoteSubscription({ current_period_starts_at: Date.now(), current_period_ends_at: ends, ends_at: ends, ...change })]);
      };

      // Compra: o aviso chega duas vezes e gera um só pedido de leitura.
      bought();
      const receiveNotice = makeReceiveBillingNoticeHandler({ uow: apiUow, now, newId: randomUUID });
      const notice = { noticeId: randomUUID(), userIds: [userId, randomUUID()] };
      await receiveNotice(notice);
      await receiveNotice(notice);
      await expect(relay()).resolves.toBe(1);
      await vi.waitFor(async () => expect(await view(userId)).toMatchObject({ plan: 'PREMIUM', subscription: { period: 'MONTHLY', willRenew: true } }), WAIT);

      // O aviso do cancelamento se perde: a conciliação percebe que o período está no fim.
      await admin
        .update(subscriptions)
        .set({ periodEndsAt: new Date(Date.now() + 10 * 60_000), readAt: new Date(Date.now() - 2 * 60 * 60_000) })
        .where(eq(subscriptions.userId, userId));
      await admin.update(outbox).set({ createdAt: new Date(Date.now() - 2 * 60 * 60_000) }).where(eq(outbox.aggregateId, userId));
      await expect(reconcileSubscriptions({ uow: apiUow, now, newId: randomUUID })).resolves.toBe(1);
      await expect(reconcileSubscriptions({ uow: apiUow, now, newId: randomUUID })).resolves.toBe(0);
      const ended = Date.now() - 1_000;
      bought({ status: 'expired', gives_access: false, auto_renewal_status: 'will_not_renew', current_period_ends_at: ended, ends_at: ended });
      await relay();
      await vi.waitFor(async () => expect(await view(userId)).toMatchObject({ plan: 'FREE', subscription: null }), WAIT);

      // Pedido do app: o limite por hora conta com o relógio e o papel reais.
      const refresh = makeRefreshEntitlementsHandler({ uow: apiUow, now, newId: randomUUID });
      const command = () => ({ commandId: randomUUID(), issuedAt: now().toISOString(), payload: {} });
      for (let i = 0; i < 10; i += 1) await refresh(userId, command());
      await expect(refresh(userId, command())).rejects.toBeInstanceOf(RefreshLimitReached);

      // Os pedidos publicados e ainda sem resposta voltam à publicação; os atendidos, não.
      await consumer.close();
      await relay();
      await expect(apiUow.run((tx) => tx.outbox.requeueStalled(new Date(Date.now() + 60_000)))).resolves.toBe(10);

      await makeRequestAccountDeletionHandler({ uow: apiUow, now, newId: randomUUID, logger, revocation: null })(userId, command());
      const [pending] = await admin.select({ envelope: outbox.envelope }).from(outbox).where(eq(outbox.eventType, 'AccountDeletionRequested'));
      const erase = makeAccountDeletionProcessor({
        uow: workerUow, images: memoryEssayImages().images, revocation: unconfiguredAccessRevocation(), subscriptions: provider, logger, now, newId: randomUUID,
      });
      await erase(deliveryOf(pending!.envelope));
      expect(revenueCat.customers.has(userId)).toBe(false);
      await expect(sync(userId)).resolves.toBe('inactive_account');
      expect(revenueCat.customers.has(userId)).toBe(false);
    } finally {
      await revenueCat.close();
    }
  });
});
