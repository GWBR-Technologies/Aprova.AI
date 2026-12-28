import { sql } from 'drizzle-orm';

import { InvalidCommand } from '../application/errors.ts';
import { createDatabase, type Database } from '../infrastructure/persistence/database.ts';
import { requireEnv } from './env.ts';

/** Só abre a conexão de escrita se o operador tiver nomeado o banco certo. */
export async function withDatabase<T>(expected: string, work: (db: Database) => Promise<T>): Promise<T> {
  const db = createDatabase(requireEnv('DATABASE_URL'), 1);
  try {
    const { rows } = await db.execute<{ name: string }>(sql`SELECT current_database() AS name`);
    if (rows[0]?.name !== expected) throw new InvalidCommand(`o banco conectado é "${rows[0]?.name}", e não "${expected}"`);
    return await work(db);
  } finally {
    await db.$client.end();
  }
}
