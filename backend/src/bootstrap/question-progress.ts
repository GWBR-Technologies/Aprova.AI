import { parseArgs } from 'node:util';

import { rebuildQuestionProgress } from '../application/events/question-progress.projector.ts';
import { rebuildStudyDays } from '../application/events/study-day.projector.ts';
import { drizzleUnitOfWork } from '../infrastructure/persistence/unit-of-work.ts';
import { withDatabase } from './operator-database.ts';

// Refaz o estado das questões respondidas e os dias de estudo a partir do que está gravado. Pode rodar com
// o sistema no ar e ser repetido: use ao publicar uma das projeções, para incluir o que veio antes dela.
const USAGE = `Uso: npm run progress:rebuild -- --database <banco>
--database repete o nome do banco de DATABASE_URL.`;

try {
  const { database } = parseArgs({ options: { database: { type: 'string' } } }).values;
  if (!database) throw new Error(USAGE);
  const [answered, active] = await withDatabase(database, async (db) => {
    const uow = drizzleUnitOfWork(db);
    return [await rebuildQuestionProgress(uow), await rebuildStudyDays(uow)];
  });
  console.log(`Alunos com respostas, refeitos: ${answered}. Com dias de estudo: ${active}`);
} catch (err) {
  console.error(err instanceof Error ? err.message : 'erro desconhecido');
  process.exitCode = 1;
}
