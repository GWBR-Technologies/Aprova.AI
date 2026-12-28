import { fileURLToPath } from 'node:url';

import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { projectEssayThemeView } from '../../src/application/events/essay-theme-view.projector.ts';
import { contentReadStore } from '../../src/infrastructure/persistence/content-read-models.repository.ts';
import { createDatabase, type Database } from '../../src/infrastructure/persistence/database.ts';
import { essayThemes } from '../../src/infrastructure/persistence/schema-content.ts';
import { drizzleUnitOfWork } from '../../src/infrastructure/persistence/unit-of-work.ts';
import { exampleTheme } from '../support/content-memory-store.ts';

// Acervo com Postgres real. Usa TEST_DATABASE_URL e recria os esquemas: use só um banco descartável.
// Todo o conteúdo é inventado e marcado como EXEMPLO; nenhuma prova real entra nos testes.
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('integração do acervo', () => {
  let db: Database;

  beforeAll(async () => {
    db = createDatabase(url ?? '', 5);
    await db.execute(sql`DROP SCHEMA IF EXISTS "write" CASCADE`);
    await db.execute(sql`DROP SCHEMA IF EXISTS "read" CASCADE`);
    await db.execute(sql`DROP SCHEMA IF EXISTS "drizzle" CASCADE`);
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)) });
  });

  afterAll(async () => {
    await db?.$client.end();
  });

  it('o catálogo e a projeção acompanham a publicação e a retirada de um tema', async () => {
    const uow = drizzleUnitOfWork(db);
    const reads = contentReadStore(db);
    const { version: contentVersion, aggregateVersion: version, ...fields } = exampleTheme({ id: crypto.randomUUID() });
    await db.insert(essayThemes).values({ ...fields, contentVersion, version, updatedAt: new Date() });
    const expected = exampleTheme({ id: fields.id });

    expect(await uow.run((tx) => projectEssayThemeView(tx, fields.id))).toBe(true);
    expect(await uow.run((tx) => projectEssayThemeView(tx, fields.id))).toBe(false);
    expect(await uow.run((tx) => tx.essayThemes.findPublished(fields.id))).toMatchObject(expected);
    expect(await reads.essayTheme(fields.id)).toMatchObject(expected);
    expect(await reads.essayThemes('enem')).toHaveLength(1);

    await db.update(essayThemes).set({ status: 'withdrawn', version: 2 }).where(eq(essayThemes.id, fields.id));
    expect(await uow.run((tx) => projectEssayThemeView(tx, fields.id))).toBe(true);
    // Um evento de publicação atrasado, com a versão antiga, não traz o tema de volta.
    expect(await uow.run((tx) => tx.contentReadModels.upsertEssayThemeView(expected))).toBe(false);
    expect(await reads.essayTheme(fields.id)).toBeNull();
    expect(await reads.essayThemes('enem')).toEqual([]);
    expect(await uow.run((tx) => tx.essayThemes.findPublished(fields.id))).toBeNull();
    expect(await uow.run((tx) => tx.essayThemes.find(fields.id))).toMatchObject({ status: 'withdrawn' });
  });
});
