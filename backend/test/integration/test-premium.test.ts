import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDatabase, type Database } from '../../src/infrastructure/persistence/database.ts';
import { entitlementRepository } from '../../src/infrastructure/persistence/entitlement.repository.ts';
import { drizzleUnitOfWork } from '../../src/infrastructure/persistence/unit-of-work.ts';

// Executa o comando de operador como um processo de verdade, como quem o usa. A parte com banco usa
// TEST_DATABASE_URL e recria os esquemas: use só uma instância descartável.
const dbUrl = process.env.TEST_DATABASE_URL;
const script = fileURLToPath(new URL('../../src/bootstrap/test-premium.ts', import.meta.url));
const tomorrow = () => new Date(Date.now() + 24 * 60 * 60_000).toISOString();

function run(args: string[], env: NodeJS.ProcessEnv) {
  return new Promise<{ code: number; output: string }>((resolve) => {
    execFile(process.execPath, [script, ...args], { env }, (error, stdout, stderr) => {
      resolve({ code: error ? Number(error.code) : 0, output: stdout + stderr });
    });
  });
}

describe('Premium de teste: recusas antes de tocar no banco', () => {
  // Porta fechada: se o comando tentasse conectar, a saída seria outra.
  const DATABASE_URL = 'postgres://ninguem@127.0.0.1:1/nada';

  it.each([{ NODE_ENV: 'production' }, { NODE_ENV: 'staging' }, {}])('recusa rodar com %o', async (env) => {
    const { code, output } = await run(['grant', randomUUID(), tomorrow()], { DATABASE_URL, ...env });
    expect(code).toBe(1);
    expect(output).toContain('Recusado: o comando só roda com NODE_ENV');
  });

  it.each([
    'postgres://aprova_admin:segredo@postgres:5432/aprovaai',
    'postgres://aprova_admin:segredo@db.exemplo.com/aprovaai',
    'postgres://aprova_admin:segredo@localhost/aprovaai?host=postgres',
  ])('recusa banco que não é local: %s', async (url) => {
    const { code, output } = await run(['grant', randomUUID(), tomorrow()], { DATABASE_URL: url, NODE_ENV: 'development' });
    expect(code).toBe(1);
    expect(output).toContain('Recusado: o comando só roda contra um banco local');
    expect(output).not.toContain('segredo');
  });

  it.each(['localhost', '127.0.0.1', '[::1]'])('aceita o host local %s', async (host) => {
    const { output } = await run(['grant', randomUUID(), tomorrow()], { DATABASE_URL: `postgres://ninguem@${host}:1/nada`, NODE_ENV: 'test' });
    expect(output).not.toContain('Recusado');
    // Passou da verificação e tentou conectar; o código do erro muda se a máquina não tiver IPv6.
    expect(output).toMatch(/connect E[A-Z]+/);
  });

  it('exige validade no futuro e argumentos válidos', async () => {
    const env = { DATABASE_URL, NODE_ENV: 'test' };
    const outputs = await Promise.all([
      run(['grant', randomUUID()], env),
      run(['grant', randomUUID(), 'para sempre'], env),
      run(['grant', 'nao-e-uuid', tomorrow()], env),
      run([], env),
      run(['grant', randomUUID(), '2020-01-01T00:00:00Z'], env),
    ]);
    expect(outputs.map((o) => o.code)).toEqual([1, 1, 1, 1, 1]);
    for (const o of outputs.slice(0, 4)) expect(o.output).toContain('Uso:');
    expect(outputs[4]?.output).toContain('a validade precisa estar no futuro');
  });
});

describe.skipIf(!dbUrl)('Premium de teste com PostgreSQL', () => {
  let db: Database;
  const env = { DATABASE_URL: dbUrl ?? '', NODE_ENV: 'test' };

  beforeAll(async () => {
    db = createDatabase(dbUrl ?? '', 2);
    await db.execute(sql`DROP SCHEMA IF EXISTS "write" CASCADE`);
    await db.execute(sql`DROP SCHEMA IF EXISTS "read" CASCADE`);
    await db.execute(sql`DROP SCHEMA IF EXISTS "drizzle" CASCADE`);
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)) });
  });

  afterAll(async () => {
    await db?.$client.end();
  });

  it('libera até a validade e remove', async () => {
    const userId = await drizzleUnitOfWork(db).run((tx) => tx.users.findOrCreate('google', randomUUID()));
    const plan = (at: Date) => entitlementRepository(db).get(userId, at);
    const until = tomorrow();

    expect(await run(['grant', userId, until], env)).toMatchObject({ code: 0 });
    expect(await plan(new Date())).toBe('PREMIUM');
    expect(await plan(new Date(until))).toBe('FREE');

    expect(await run(['revoke', userId], env)).toMatchObject({ code: 0 });
    expect(await plan(new Date())).toBe('FREE');
  });

  it('recusa usuário que não existe', async () => {
    const { code, output } = await run(['grant', randomUUID(), tomorrow()], env);
    expect(code).toBe(1);
    expect(output).toContain('Usuário não encontrado');
  });
});
