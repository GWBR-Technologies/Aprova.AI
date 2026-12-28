import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

import { z } from 'zod';

import { makeReapplyAccountDeletionsHandler } from '../application/account/reapply-account-deletions.handler.ts';
import type { AccountDeletionRecord } from '../application/ports/account.port.ts';
import { drizzleUnitOfWork } from '../infrastructure/persistence/unit-of-work.ts';
import { withDatabase } from './operator-database.ts';

// Leva os registros mínimos de exclusão para fora do banco e refaz as exclusões depois de restaurar um
// backup. O arquivo só tem códigos derivados e datas: não identifica ninguém.
const USAGE = `Uso:
  node src/bootstrap/account-deletions.ts export --database <banco> > <arquivo.json>
  node src/bootstrap/account-deletions.ts reapply <arquivo.json> --database <banco>
--database repete o nome do banco de DATABASE_URL.`;

const recordsSchema = z.array(
  z.object({
    accountHash: z.string().regex(/^[0-9a-f]{64}$/),
    requestedAt: z.coerce.date(),
    completedAt: z.coerce.date().nullable(),
  }),
) satisfies z.ZodType<AccountDeletionRecord[]>;

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { database: { type: 'string' } } });
  const [action, file, ...rest] = positionals;
  if (!values.database || rest.length > 0) throw new Error(USAGE);

  if (action === 'export' && !file) {
    const records = await withDatabase(values.database, (db) => drizzleUnitOfWork(db).run((tx) => tx.accountDeletions.list()));
    console.log(JSON.stringify(records, null, 2));
    return;
  }
  if (action === 'reapply' && file) {
    const records = recordsSchema.parse(JSON.parse(await readFile(file, 'utf8')));
    const restarted = await withDatabase(values.database, (db) =>
      makeReapplyAccountDeletionsHandler({ uow: drizzleUnitOfWork(db), now: () => new Date(), newId: randomUUID })(records),
    );
    console.log(`Registros lidos: ${records.length}. Exclusões recomeçadas: ${restarted}. O relay e os Workers precisam estar no ar para concluí-las.`);
    return;
  }
  throw new Error(USAGE);
}

try {
  await main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
