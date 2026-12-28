import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pino from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { makeLoginHandler } from '../../src/application/auth/login.handler.ts';
import { makeRefreshHandler } from '../../src/application/auth/refresh.handler.ts';
import { makeRegisterPushTokenHandler } from '../../src/application/commands/register-push-token.handler.ts';
import { makeRequestAccountDeletionHandler } from '../../src/application/commands/request-account-deletion.handler.ts';
import type { OutboxMessage } from '../../src/application/messages.ts';
import { unconfiguredSubscriberRemoval } from '../../src/infrastructure/billing/unconfigured.subscription-provider.adapter.ts';
import { createDatabase, type Database } from '../../src/infrastructure/persistence/database.ts';
import { answerKeys, examPapers, questions } from '../../src/infrastructure/persistence/schema-content.ts';
import { drizzleUnitOfWork } from '../../src/infrastructure/persistence/unit-of-work.ts';
import { makeAccountDeletionProcessor } from '../../src/workers/account-deletion/account-deletion.worker.ts';
import { purgeExpired } from '../../src/workers/relay/retention.ts';
import { deletionCommand, deliveryOf, fakeRevocation } from '../support/account-deletion.ts';
import { examplePaper, exampleQuestion } from '../support/content-memory-store.ts';
import { memoryEssayImages } from '../support/essay-images.ts';

// Banco real, com os papéis restritos da API e dos Workers. Recria os esquemas: use só uma instância
// descartável em TEST_DATABASE_URL.
const dbUrl = process.env.TEST_DATABASE_URL;
const script = fileURLToPath(new URL('../../src/bootstrap/account-deletions.ts', import.meta.url));

describe.skipIf(!dbUrl)('exclusão de conta com PostgreSQL', () => {
  let owner: Database;
  let apiDb: Database;
  let workerDb: Database;
  let questionId: string;
  const now = () => new Date();
  const subject = randomUUID();
  let userId: string;
  let otherId: string;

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

    const { version: contentVersion, ...paper } = examplePaper();
    const question = exampleQuestion(paper.id, 1);
    questionId = question.id;
    await owner.insert(examPapers).values({ ...paper, contentVersion, booklet: 'EXEMPLO', retrievedAt: now(), updatedAt: now() });
    await owner.insert(questions).values(question);
    await owner.insert(answerKeys).values({ questionId, version: 1, correctOption: 'A', officialStatus: 'final', sourceUrl: question.sourceUrl, createdAt: now() });
  });

  afterAll(async () => {
    await Promise.all([apiDb?.$client.end(), workerDb?.$client.end(), owner?.$client.end()]);
  });

  /** Uma linha do aluno em cada tabela que guarda dados dele. */
  async function fill(user: string, id = randomUUID()) {
    await owner.execute(sql`INSERT INTO "write".entitlements (user_id, plan) VALUES (${user}, 'PREMIUM')`);
    await owner.execute(sql`INSERT INTO "write".feedback (id, user_id, reason, message, screen, content_revision, app_version, platform, os_version, created_at, received_at) VALUES (${id}, ${user}, 'other', 'relato do aluno', 'settings', 0, '1.0.0', 'android', '16', now(), now())`);
    await owner.execute(sql`INSERT INTO "write".subscriptions (user_id, store, purchase_id, period, status, period_ends_at, will_renew, read_at) VALUES (${user}, 'PLAY_STORE', ${id}, 'MONTHLY', 'active', now(), true, now())`);
    await owner.execute(sql`INSERT INTO "write".refresh_tokens (id, user_id, family_id, token_hash, expires_at) VALUES (${id}, ${user}, ${id}, sha256(${id}::text::bytea), now() + interval '1 day')`);
    await owner.execute(sql`INSERT INTO "write".command_log (user_id, command_id, command_type, payload_hash, response) VALUES (${user}, ${id}, 'SubmitEssay', ''::bytea, '{}')`);
    await owner.execute(sql`INSERT INTO "write".essays (id, user_id, command_id, text, status, quota_period) VALUES (${id}, ${user}, ${id}, 'texto do aluno', 'processing', '2026-10')`);
    await owner.execute(sql`INSERT INTO "write".ai_usage (essay_id, attempt, model, prompt_version, input_tokens, cached_input_tokens, output_tokens, cost_usd) VALUES (${id}, 1, 'falso', 'v', 1, 0, 1, 0.5)`);
    await owner.execute(sql`INSERT INTO "write".consents (user_id, command_id, purpose, version, granted, recorded_at) VALUES (${user}, ${id}, 'essay_ai', 'v', true, now())`);
    await owner.execute(sql`INSERT INTO "write".essay_quota (user_id, period, used) VALUES (${user}, '2026-10', 1)`);
    await owner.execute(sql`INSERT INTO "write".question_answers (id, user_id, command_id, payload, answered_at) VALUES (${id}, ${user}, ${id}, '{}', now())`);
    await owner.execute(sql`INSERT INTO "write".practice_answers (id, user_id, question_id, selected_option, answer_key_version, answered_at) VALUES (${id}, ${user}, ${questionId}, 'A', 1, now())`);
    await owner.execute(sql`INSERT INTO "write".routine_progress (id, user_id, command_id, payload, recorded_at) VALUES (${id}, ${user}, ${id}, '{}', now())`);
    await owner.execute(sql`INSERT INTO "write".focus_sessions (id, user_id, method, started_at, focus_seconds, break_seconds, completed, recorded_at) VALUES (${id}, ${user}, 'pomodoro', now(), 60, 0, true, now())`);
    await owner.execute(sql`INSERT INTO "write".mock_exams (id, user_id, command_id, payload, status) VALUES (${id}, ${user}, ${id}, '{}', 'processing')`);
    await owner.execute(sql`INSERT INTO "write".push_tokens (token, user_id) VALUES (${id}, ${user})`);
    await owner.execute(sql`INSERT INTO "write".study_profiles (user_id) VALUES (${user})`);
    await owner.execute(sql`INSERT INTO "write".study_schedules (user_id, weekdays) VALUES (${user}, '{1}')`);
    await owner.execute(sql`INSERT INTO "write".study_schedule_blocks (user_id, block_id, position, title, start_time, duration_minutes, weekdays, exam) VALUES (${user}, ${id}, 0, 'EXEMPLO', '19:00', 30, '{1}', 'enem')`);
    await owner.execute(sql`INSERT INTO "read".essay_view (essay_id, user_id, status, aggregate_version, created_at, as_of) VALUES (${id}, ${user}, 'processing', 1, now(), now())`);
    await owner.execute(sql`INSERT INTO "read".mock_exam_view (mock_exam_id, user_id, status, aggregate_version, created_at, as_of) VALUES (${id}, ${user}, 'processing', 1, now(), now())`);
    await owner.execute(sql`INSERT INTO "read".performance_summary (user_id, data, as_of) VALUES (${user}, '{}', now())`);
    await owner.execute(sql`INSERT INTO "read".question_progress (user_id, question_id, exam, area, selected_option, answered_at, streak, times_wrong, answer_key_version, as_of) VALUES (${user}, ${questionId}, 'enem', 'humanas', 'A', now(), 0, 0, 1, now())`);
    await owner.execute(sql`INSERT INTO "read".study_profile_view (user_id, aggregate_version, as_of) VALUES (${user}, 1, now())`);
    await owner.execute(sql`INSERT INTO "read".study_schedule_view (user_id, weekdays, blocks, aggregate_version, as_of) VALUES (${user}, '{1}', '[]', 1, now())`);
    await owner.execute(sql`INSERT INTO "read".focus_daily (user_id, day, method, sessions, completed_sessions, focus_seconds, longest_focus_seconds, as_of) VALUES (${user}, '2026-10-31', 'pomodoro', 1, 1, 60, 60, now())`);
    await owner.execute(sql`INSERT INTO "read".study_daily (user_id, day, questions, focus_seconds, mock_exams, essays, as_of) VALUES (${user}, '2026-10-31', 1, 60, 0, 1, now())`);

    const submitted = { type: 'EssaySubmitted', payload: { essayId: id, userId: user } };
    const deadLettered = { type: 'MessageDeadLettered', payload: { original: submitted } };
    for (const envelope of [submitted, deadLettered]) {
      await owner.execute(sql`INSERT INTO "write".outbox (event_id, event_type, aggregate_id, correlation_id, envelope) VALUES (${randomUUID()}, ${envelope.type}, ${id}, ${id}, ${JSON.stringify(envelope)}::jsonb)`);
    }
    return id;
  }

  /** Quantas linhas de cada tabela citam o valor, em qualquer coluna. */
  async function rowsMentioning(value: string): Promise<Record<string, number>> {
    const { rows } = await owner.execute<{ name: string; count: number }>(sql`
      SELECT format('%s.%s', table_schema, table_name) AS name,
        (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I t WHERE t::text LIKE %L', table_schema, table_name, '%' || ${value}::text || '%'), false, true, '')))[1]::text::int AS count
      FROM information_schema.tables WHERE table_schema IN ('write', 'read') AND table_type = 'BASE TABLE'`);
    return Object.fromEntries(rows.filter((r) => r.count > 0).map((r) => [r.name, r.count]));
  }

  const tablesWithUserId = async () => {
    const { rows } = await owner.execute<{ name: string }>(
      sql`SELECT format('%s.%s', table_schema, table_name) AS name FROM information_schema.columns WHERE column_name = 'user_id' AND table_schema IN ('write', 'read')`,
    );
    return rows.map((r) => r.name);
  };

  const storage = memoryEssayImages();
  const apiDeps = () => ({ uow: drizzleUnitOfWork(apiDb), now, newId: randomUUID });
  const request = (user: string, code?: string) =>
    makeRequestAccountDeletionHandler({ ...apiDeps(), logger: pino({ level: 'silent' }), revocation: null })(user, deletionCommand(randomUUID(), { appleAuthorizationCode: code }));
  const requestedEvent = async (user: string) => {
    const { rows } = await owner.execute<{ envelope: OutboxMessage }>(
      sql`SELECT envelope FROM "write".outbox WHERE event_type = 'AccountDeletionRequested' AND aggregate_id = ${user} ORDER BY id DESC LIMIT 1`,
    );
    return rows[0]!.envelope;
  };
  const processDeletion = async (user: string, revocation = fakeRevocation()) =>
    makeAccountDeletionProcessor({ uow: drizzleUnitOfWork(workerDb), images: storage.images, revocation: revocation.port, subscriptions: unconfiguredSubscriberRemoval, logger: pino({ level: 'silent' }), now, newId: randomUUID })(
      deliveryOf(await requestedEvent(user)),
    );
  const authDeps = () => ({
    ...apiDeps(),
    identity: { verify: async (_: string, idToken: string) => idToken },
    accessTokens: { issue: async (user: string) => ({ token: user, expiresAt: now() }), verify: async () => null },
    refreshTtlMs: 60_000,
  });
  const login = (idToken: string = subject) => makeLoginHandler(authDeps())({ provider: 'apple', idToken });

  beforeEach(async () => {
    for (const table of ['practice_answers', 'outbox', 'ai_usage', 'account_deletions']) await owner.execute(sql`DELETE FROM "write".${sql.identifier(table)}`);
    await owner.execute(sql`TRUNCATE "write".users CASCADE`);
    userId = (await login()).accessToken;
    otherId = (await login(randomUUID())).accessToken;
  });

  it('apaga todas as linhas do aluno, mantém as dos outros e deixa só o registro mínimo', async () => {
    const essayId = await fill(userId);
    await fill(otherId);
    storage.upload(userId, essayId);
    // Garante que o cenário cobre toda tabela com user_id: uma tabela nova precisa entrar em fill() e em erase_account.
    expect(Object.keys(await rowsMentioning(userId))).toEqual(expect.arrayContaining(await tablesWithUserId()));
    const others = await rowsMentioning(otherId);

    await request(userId, 'codigo');
    await processDeletion(userId);

    // Os dois eventos da própria exclusão, só com o identificador, saem na limpeza do outbox.
    expect(await rowsMentioning(userId)).toEqual({ 'write.outbox': 2 });
    expect(await rowsMentioning(essayId)).toEqual({});
    expect(await rowsMentioning(otherId)).toEqual(others);
    expect(storage.objects.size).toBe(0);
    const { rows: costs } = await owner.execute(sql`SELECT count(*)::int AS count, count(essay_id)::int AS linked FROM "write".ai_usage`);
    expect(costs).toEqual([{ count: 2, linked: 1 }]);
    const { rows: records } = await owner.execute(
      sql`SELECT account_hash = sha256(convert_to(${userId}::text, 'UTF8')) AS matches, completed_at IS NOT NULL AS completed, revocation FROM "write".account_deletions`,
    );
    expect(records).toEqual([{ matches: true, completed: true, revocation: null }]);

    // O reenvio do pedido continua recebendo o 202, e o login cria uma conta nova.
    await expect(request(userId)).resolves.toMatchObject({ replayed: true });
    const fresh = (await login()).accessToken;
    expect(fresh).not.toBe(userId);
    expect(Object.keys(await rowsMentioning(fresh)).sort()).toEqual(['write.refresh_tokens', 'write.users']);
  });

  it('comandos e renovações simultâneos ao pedido não travam nem deixam nada valendo', async () => {
    const register = makeRegisterPushTokenHandler(apiDeps());
    const refresh = makeRefreshHandler(authDeps());
    for (let round = 0; round < 10; round += 1) {
      const session = await login(`simultâneo-${round}`);
      const user = session.accessToken;
      const attempts = await Promise.allSettled([
        ...[1, 2].map((n) => register(user, { commandId: randomUUID(), issuedAt: now().toISOString(), payload: { token: `aparelho-${round}-${n}` } })),
        refresh({ refreshToken: session.refreshToken }),
        request(user),
        request(user),
      ]);
      const refused = attempts.filter((a) => a.status === 'rejected').map((a) => (a.reason as Error).constructor.name);
      expect(refused.every((name) => name === 'Unauthenticated' || name === 'AccountDeleting')).toBe(true);
      expect(attempts.slice(-2).filter((a) => a.status === 'fulfilled')).toHaveLength(2);

      const { rows } = await owner.execute(sql`SELECT count(*)::int AS count FROM "write".push_tokens WHERE user_id = ${user}`);
      expect(rows).toEqual([{ count: 0 }]);
      // O app pode insistir na renovação bem durante o apagamento.
      const retries = Promise.allSettled([1, 2, 3].map(() => refresh({ refreshToken: session.refreshToken })));
      await processDeletion(user);
      for (const retry of await retries) expect(retry).toMatchObject({ status: 'rejected', reason: { name: 'Error', message: expect.stringMatching(/Conta em exclusão|Credencial/) } });
      expect(await rowsMentioning(user)).toEqual({ 'write.outbox': 2 });
    }
  }, 30_000);

  it('o papel dos Workers só apaga pela função, e só uma conta em exclusão', async () => {
    const denied = { cause: { code: '42501' } };
    const erase = (db: Database) => db.execute(sql`SELECT "write".erase_account(${userId}::uuid)`);
    await expect(workerDb.execute(sql`DELETE FROM "write".users`)).rejects.toMatchObject(denied);
    await expect(workerDb.execute(sql`DELETE FROM "write".essays`)).rejects.toMatchObject(denied);
    await expect(erase(apiDb)).rejects.toMatchObject(denied);
    await expect(erase(workerDb)).rejects.toMatchObject({ cause: { code: 'P0001' } });
    expect(await rowsMentioning(userId)).toMatchObject({ 'write.users': 1 });
  });

  it('o reconciliador republica um pedido parado e deixa em paz o que terminou', async () => {
    await request(userId, 'codigo');
    const requeue = async () => {
      await owner.execute(sql`UPDATE "write".outbox SET published_at = now() - interval '1 hour'`);
      return drizzleUnitOfWork(apiDb).run((tx) => tx.outbox.requeueStalled(new Date(Date.now() - 60_000)));
    };
    expect(await requeue()).toBe(1);

    const revocation = fakeRevocation();
    revocation.setDown(true);
    await expect(processDeletion(userId, revocation)).rejects.toThrow();
    expect(await requeue()).toBe(1);

    revocation.setDown(false);
    await processDeletion(userId, revocation);
    expect(await requeue()).toBe(0);
  });

  it('depois de restaurar um backup, o comando do operador refaz a exclusão', async () => {
    const database = new URL(dbUrl ?? '').pathname.slice(1);
    const run = (...args: string[]) =>
      new Promise<{ code: number; stdout: string; stderr: string }>((resolve) => {
        const env = { DATABASE_URL: `${dbUrl}?options=${encodeURIComponent('-c role=aprova_api')}` };
        execFile(process.execPath, [script, ...args], { env }, (error, stdout, stderr) => resolve({ code: error ? Number(error.code) : 0, stdout, stderr }));
      });
    await request(userId);
    await processDeletion(userId);
    const exported = await run('export', '--database', database);
    expect(exported.code).toBe(0);
    expect(exported.stdout).not.toContain(userId);

    // O backup é anterior ao pedido: tem a conta e os dados, e não tem o registro da exclusão.
    await owner.execute(sql`DELETE FROM "write".account_deletions`);
    await owner.execute(sql`DELETE FROM "write".outbox`);
    await owner.execute(sql`INSERT INTO "write".users (id, provider, provider_sub) VALUES (${userId}, 'apple', ${subject})`);
    await fill(userId);
    const others = await rowsMentioning(otherId);

    const folder = await mkdtemp(join(tmpdir(), 'exclusoes-'));
    try {
      const file = join(folder, 'exclusoes.json');
      await writeFile(file, exported.stdout);
      const wrongDatabase = await run('reapply', file, '--database', 'outro');
      expect(wrongDatabase).toMatchObject({ code: 1, stdout: '' });
      expect((await run('reapply', file, '--database', database)).stdout).toContain('Exclusões recomeçadas: 1');
    } finally {
      await rm(folder, { recursive: true });
    }

    await expect(login()).rejects.toThrow('Conta em exclusão');
    await processDeletion(userId);
    expect(await rowsMentioning(userId)).toEqual({ 'write.outbox': 2 });
    expect(await rowsMentioning(otherId)).toEqual(others);
  });

  it('a limpeza periódica remove só o que passou do prazo', async () => {
    const recent = await fill(userId);
    const old = randomUUID();
    const days = (n: number) => sql.raw(`now() - interval '${n} days'`);
    await owner.execute(sql`INSERT INTO "write".refresh_tokens (id, user_id, family_id, token_hash, expires_at, revoked_at) VALUES
      (${old}, ${userId}, ${old}, 'vencido', ${days(31)}, NULL), (${randomUUID()}, ${userId}, ${old}, 'revogado', now(), ${days(31)}), (${randomUUID()}, ${userId}, ${old}, 'recente', ${days(29)}, ${days(29)})`);
    await owner.execute(sql`INSERT INTO "write".command_log (user_id, command_id, command_type, payload_hash, response, received_at) VALUES (${userId}, ${old}, 'SubmitEssay', '', '{}', ${days(91)})`);
    await owner.execute(sql`INSERT INTO "write".processed_events (consumer, event_id, processed_at) VALUES ('t', ${old}, ${days(91)}), ('t', ${recent}, ${days(89)})`);
    await owner.execute(sql`UPDATE "write".outbox SET published_at = ${days(8)} WHERE event_type = 'EssaySubmitted'`);

    const purge = () => purgeExpired({ uow: drizzleUnitOfWork(apiDb), now });
    expect(await purge()).toEqual({ outbox: 1, sessions: 2, commands: 1, processedEvents: 1, feedback: 0 });
    expect(await purge()).toEqual({ outbox: 0, sessions: 0, commands: 0, processedEvents: 0, feedback: 0 });
    expect(await rowsMentioning(recent)).toMatchObject({ 'write.command_log': 1, 'write.processed_events': 1, 'write.outbox': 1, 'write.refresh_tokens': 1 });
  });
});
