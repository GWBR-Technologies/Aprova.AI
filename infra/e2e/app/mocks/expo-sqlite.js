// SQLite de verdade, o do próprio Node, na memória.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite');

module.exports = {
  openDatabaseAsync: async () => {
    const db = new DatabaseSync(':memory:');
    return {
      execAsync: async (sql) => db.exec(sql),
      runAsync: async (sql, params = []) => db.prepare(sql).run(...params),
      getAllAsync: async (sql, params = []) => db.prepare(sql).all(...params),
      getFirstAsync: async (sql, params = []) => db.prepare(sql).get(...params) ?? null,
      withTransactionAsync: async (task) => {
        db.exec('BEGIN');
        try {
          await task();
          db.exec('COMMIT');
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      },
    };
  },
};
