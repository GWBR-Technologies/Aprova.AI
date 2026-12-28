import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';

import { makeImportContentHandler } from '../application/content/import-content.handler.ts';
import { makePublishContentHandler } from '../application/content/publish-content.handler.ts';
import { makeReviewContentHandler } from '../application/content/review-content.handler.ts';
import { makeWithdrawContentHandler } from '../application/content/withdraw-content.handler.ts';
import { readContentFolder } from '../infrastructure/content/content-folder.ts';
import { contentAdminUnitOfWork } from '../infrastructure/persistence/content-admin.repository.ts';
import { withDatabase } from './operator-database.ts';
import { contentImagesFromEnv, storageClientFromEnv } from './storage.ts';

// Carga do acervo por operador. Não há rota pública para isto.
const USAGE = `Uso:
  npm run content:check    -- <pasta>
  npm run content:import   -- <pasta> --by <nome> --database <banco>
  npm run content:review   -- <pasta> --by <nome> --database <banco>
  npm run content:publish  -- <pasta> --database <banco>
  npm run content:withdraw -- <identificador> --database <banco>
O identificador é o que content:check mostra. --database repete o nome do banco de DATABASE_URL.`;

class UsageError extends Error {}

const required = (value: string | undefined): string => value?.trim() || usage();

function usage(): never {
  throw new UsageError(USAGE);
}

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { by: { type: 'string' }, database: { type: 'string' } } });
  const [action, target, ...rest] = positionals;
  if (!target || rest.length > 0) usage();

  if (action === 'check') {
    const { draft, hash } = await readContentFolder(target);
    const size = draft.kind === 'exam-paper' ? `${draft.questions.length} questões` : `tema ${draft.position}`;
    console.log(`Válido: ${draft.slug}, versão ${draft.contentVersion}, ${size}\nConteúdo: ${hash}`);
    return;
  }

  const now = () => new Date();
  await withDatabase(required(values.database), async (db) => {
    const deps = { uow: contentAdminUnitOfWork(db), now, newId: randomUUID };
    switch (action) {
      case 'import': {
        const by = required(values.by);
        const loaded = await readContentFolder(target);
        const outcome = await makeImportContentHandler(deps)(loaded, by);
        console.log(outcome === 'saved' ? `Rascunho gravado: ${loaded.draft.slug}. Falta a revisão de outra pessoa.` : 'Nada mudou: este conteúdo já estava importado.');
        return;
      }
      case 'review': {
        const by = required(values.by);
        const loaded = await readContentFolder(target);
        await makeReviewContentHandler(deps)(loaded, by);
        console.log(`Revisão registrada: ${loaded.draft.slug}`);
        return;
      }
      case 'publish': {
        const loaded = await readContentFolder(target);
        const report = await makePublishContentHandler({ ...deps, images: contentImagesFromEnv(storageClientFromEnv()) })(loaded);
        console.log(`Publicado: ${loaded.draft.slug} (${report.id})`);
        if (report.complete !== null) console.log(`Questões: ${report.published}. Oferecida como simulado: ${report.complete ? 'sim' : 'não, está incompleta'}.`);
        if (report.recalculating > 0) console.log(`O gabarito mudou: ${report.recalculating} simulados serão corrigidos de novo.`);
        for (const { item, reasons } of report.held) console.log(`Ficou de fora: ${item} (${reasons.join('; ')})`);
        return;
      }
      case 'withdraw': {
        const outcome = await makeWithdrawContentHandler(deps)(target);
        console.log(outcome === 'withdrawn' ? `Retirado: ${target}` : 'Nada mudou: não há versão publicada.');
        return;
      }
      default:
        usage();
    }
  });
}

try {
  await main();
} catch (err) {
  // O texto das provas não vai para a saída: só o motivo.
  console.error(err instanceof Error ? err.message : 'erro desconhecido');
  process.exitCode = 1;
}
