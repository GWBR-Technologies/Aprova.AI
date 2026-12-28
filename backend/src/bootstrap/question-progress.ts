import { parseArgs } from 'node:util';

import { rebuildQuestionProgress } from '../application/events/question-progress.projector.ts';
import { drizzleUnitOfWork } from '../infrastructure/persistence/unit-of-work.ts';
import { withDatabase } from './operator-database.ts';

// Refaz o estado das questões respondidas a partir das respostas gravadas. Pode rodar com o sistema no ar
// e ser repetido: use ao publicar a projeção, para incluir o que foi respondido antes dela.
const USAGE = `Uso: npm run progress:rebuild -- --database <banco>
--database repete o nome do banco de DATABASE_URL.`;

try {
  const { database } = parseArgs({ options: { database: { type: 'string' } } }).values;
  if (!database) throw new Error(USAGE);
  const users = await withDatabase(database, (db) => rebuildQuestionProgress(drizzleUnitOfWork(db)));
  console.log(`Alunos com respostas, refeitos: ${users}`);
} catch (err) {
  console.error(err instanceof Error ? err.message : 'erro desconhecido');
  process.exitCode = 1;
}
