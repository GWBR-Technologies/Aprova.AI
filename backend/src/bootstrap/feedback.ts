import { parseArgs } from 'node:util';

import { teamFeedbackQuery } from '../api/routes/queries/team-feedback.routes.ts';
import { makeGetTeamFeedbackHandler } from '../application/queries/get-team-feedback.handler.ts';
import { feedbackReader } from '../infrastructure/persistence/feedback.repository.ts';
import { withDatabase } from './operator-database.ts';

// Mostra os relatos dos alunos a quem tem acesso ao servidor, com os filtros de GET /v1/team/feedback.
const USAGE = `Uso:
  npm run --silent feedback:list -- --database <banco> [--since <ISO 8601>] [--until <ISO 8601>]
    [--reason answer_key|text|image|subject|other] [--questionId <uuid>] [--after <nextAfter>] [--limit <1 a 200>]
--database repete o nome do banco de DATABASE_URL. A saída é o JSON da rota.`;

const text = { type: 'string' } as const;

async function main() {
  const { values } = parseArgs({
    options: { database: text, since: text, until: text, reason: text, questionId: text, after: text, limit: text },
  });
  const { database, ...query } = values;
  const filters = teamFeedbackQuery.safeParse(query);
  if (!database || !filters.success) throw new Error(USAGE);
  const view = await withDatabase(database, (db) => makeGetTeamFeedbackHandler({ feedback: feedbackReader(db), now: () => new Date() })(filters.data));
  console.log(JSON.stringify(view, null, 2));
}

try {
  await main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
