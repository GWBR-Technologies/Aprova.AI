import { InvalidCommand } from '../errors.ts';
import type { ContentAdminUnitOfWork, LoadedContent } from '../ports/content-admin.port.ts';

type Deps = { uow: ContentAdminUnitOfWork; now: () => Date };

const sameName = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }) === 0;

/**
 * Registra a conferência contra a prova oficial. Quem revisa informa a pasta que conferiu: se o
 * rascunho no banco for outro, a revisão não vale para ele.
 */
export function makeReviewContentHandler({ uow, now }: Deps) {
  return (reviewed: LoadedContent, by: string): Promise<void> =>
    uow.run(async (tx) => {
      const { slug } = reviewed.draft;
      const current = await tx.drafts.lock(slug);
      if (!current) throw new InvalidCommand(`${slug} ainda não foi importado`);
      if (current.contentHash !== reviewed.hash) throw new InvalidCommand('a pasta revisada é diferente do rascunho importado');
      if (sameName(current.importedBy, by)) throw new InvalidCommand('a revisão precisa ser feita por outra pessoa, e não por quem importou');
      await tx.drafts.markReviewed(slug, by, now());
    });
}
