import * as SQLite from 'expo-sqlite';

import { bundledContent } from './bundled';
import { createLibrary, type LibraryDb } from './library';

let database: Promise<SQLite.SQLiteDatabase> | null = null;
function open() {
  database ??= SQLite.openDatabaseAsync('content.db');
  return database;
}

// Banco separado do outbox: o acervo não é do aluno. Abertura preguiçosa, na primeira leitura.
const lazyDb: LibraryDb = {
  execAsync: async (sql) => (await open()).execAsync(sql),
  runAsync: async (sql, params) => (await open()).runAsync(sql, params),
  getAllAsync: async (sql, params) => (await open()).getAllAsync(sql, params),
  getFirstAsync: async (sql, params) => (await open()).getFirstAsync(sql, params),
  withTransactionAsync: async (task) => (await open()).withTransactionAsync(task),
};

export const library = createLibrary(lazyDb, bundledContent);
