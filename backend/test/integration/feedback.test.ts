import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { FeedbackRecord } from '../../src/application/ports/feedback.port.ts';
import { makeGetTeamFeedbackHandler } from '../../src/application/queries/get-team-feedback.handler.ts';
import { createDatabase, type Database } from '../../src/infrastructure/persistence/database.ts';
import { feedbackReader, feedbackRepository } from '../../src/infrastructure/persistence/feedback.repository.ts';
import { examPapers, questions } from '../../src/infrastructure/persistence/schema-content.ts';
import { drizzleUnitOfWork } from '../../src/infrastructure/persistence/unit-of-work.ts';
import { purgeExpired } from '../../src/workers/relay/retention.ts';
import { examplePaper, exampleQuestion } from '../support/content-memory-store.ts';

import type { TeamFeedbackRequest, TeamFeedbackView } from '@contracts/queries/get-team-feedback.query.ts';

// Recria os esquemas do banco de TEST_DATABASE_URL: use só uma instância descartável.
const dbUrl = process.env.TEST_DATABASE_URL;
const script = fileURLToPath(new URL('../../src/bootstrap/feedback.ts', import.meta.url));

describe.skipIf(!dbUrl)('relatos com PostgreSQL', () => {
  let db: Database;
  let userId: string;
  const { version: contentVersion, ...paper } = examplePaper();
  const question = exampleQuestion(paper.id, 7);
  const context = { screen: 'review', contentRevision: 1_798_460_160, appVersion: '1.2.0', platform: 'ios', osVersion: '26.5' } as const;

  const add = async (receivedAt: string, change: Partial<FeedbackRecord> = {}) => {
    const id = randomUUID();
    await feedbackRepository(db).insert({
      id,
      userId,
      reason: 'text',
      message: null,
      question: { questionId: question.id, answerKeyVersion: 1, selectedOption: null },
      context,
      createdAt: new Date('2026-12-01T10:00:00Z'),
      receivedAt: new Date(receivedAt),
      ...change,
    });
    return id;
  };
  const query = (request: TeamFeedbackRequest = {}) => makeGetTeamFeedbackHandler({ feedback: feedbackReader(db), now: () => new Date() })(request);

  beforeAll(async () => {
    db = createDatabase(dbUrl ?? '', 2);
    await db.execute(sql`DROP SCHEMA IF EXISTS "write" CASCADE`);
    await db.execute(sql`DROP SCHEMA IF EXISTS "read" CASCADE`);
    await db.execute(sql`DROP SCHEMA IF EXISTS "drizzle" CASCADE`);
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)) });
    userId = await drizzleUnitOfWork(db).run((tx) => tx.users.findOrCreate('google', randomUUID()));
    await db.insert(examPapers).values({ ...paper, contentVersion, booklet: 'EXEMPLO', retrievedAt: new Date(), updatedAt: new Date() });
    await db.insert(questions).values(question);
  });

  afterAll(async () => {
    await db?.$client.end();
  });

  it('filtra, pagina sem repetir nem pular e diz onde achar a questão', async () => {
    const sameInstant = '2026-12-10T12:00:00.123Z';
    const inRange = [await add('2026-12-09T12:00:00Z'), await add(sameInstant), await add(sameInstant), await add(sameInstant)];
    const general = await add('2026-12-20T12:00:00Z', { reason: 'other', message: 'EXEMPLO', question: null });
    const unknown = await add('2026-12-21T12:00:00Z', { question: { questionId: randomUUID(), answerKeyVersion: 3, selectedOption: 'C' } });

    const filter = { questionId: question.id, since: '2026-12-09T12:00:00Z', until: '2026-12-20T12:00:00Z', limit: 2 };
    const first = await query(filter);
    const second = await query({ ...filter, after: first.nextAfter ?? '' });
    const seen = [...first.items, ...second.items].map((item) => item.feedbackId);
    expect(seen.toSorted()).toEqual(inRange.toSorted());
    expect(seen.at(-1)).toBe(inRange[0]);
    expect([first.items.length, second.items.length, second.nextAfter]).toEqual([2, 2, null]);
    expect((await query({ ...filter, until: sameInstant })).items).toHaveLength(1);

    const all = await query();
    expect(all.items.slice(0, 3)).toEqual([
      expect.objectContaining({ feedbackId: unknown, question: { questionId: expect.any(String), answerKeyVersion: 3, selectedOption: 'C', location: null } }),
      expect.objectContaining({ feedbackId: general, reason: 'other', message: 'EXEMPLO', question: null, context }),
      expect.objectContaining({
        question: expect.objectContaining({ location: { exam: paper.exam, year: paper.year, stage: paper.stage, number: 7, foreignLanguage: question.foreignLanguage } }),
      }),
    ]);
    expect(JSON.stringify(all)).not.toContain(userId);
  });

  it('o comando de terminal devolve o mesmo que a consulta e confere o nome do banco', async () => {
    const database = new URL(dbUrl ?? '').pathname.slice(1);
    const run = (args: string[]) =>
      new Promise<{ code: number; stdout: string; stderr: string }>((resolve) => {
        execFile(process.execPath, [script, ...args], { env: { DATABASE_URL: dbUrl } }, (error, stdout, stderr) => resolve({ code: error ? 1 : 0, stdout, stderr }));
      });

    const listed = await run(['--database', database, '--reason', 'other']);
    expect((JSON.parse(listed.stdout) as TeamFeedbackView).items).toEqual((await query({ reason: 'other' })).items);
    expect(await run(['--database', 'outro_banco'])).toMatchObject({ code: 1, stdout: '' });
    expect((await run(['--database', database, '--reason', 'qualquer'])).stderr).toContain('Uso:');
  });

  it('a limpeza apaga o que passou de 12 meses', async () => {
    await db.execute(sql`DELETE FROM "write".feedback`);
    await add('2025-12-27T12:00:00Z');
    const kept = await add('2025-12-29T12:00:00Z');

    const removed = await purgeExpired({ uow: drizzleUnitOfWork(db), now: () => new Date('2026-12-28T12:00:00Z') });
    expect(removed.feedback).toBe(1);
    expect((await query()).items.map((item) => item.feedbackId)).toEqual([kept]);
  });
});
