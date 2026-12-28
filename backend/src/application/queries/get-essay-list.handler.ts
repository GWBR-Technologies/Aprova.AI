import type { ReadStore } from '../ports/read-models.port.ts';
import { toEssayView } from './get-essay.handler.ts';

import type { EssayListView } from '@contracts/queries/get-essay-list.query.ts';

const DEFAULT_LIMIT = 20;

/** Página das redações do usuário, da mais recente à mais antiga, com cursor por createdAt. */
export function makeGetEssayListHandler(deps: { reads: ReadStore; now: () => Date }) {
  return async (userId: string, page: { before?: Date; limit?: number }): Promise<EssayListView> => {
    const limit = page.limit ?? DEFAULT_LIMIT;
    const rows = await deps.reads.essays(userId, { before: page.before ?? null, limit });
    const last = rows.at(-1);
    // asOf é a projeção mais recente da página; sem itens, é o instante da leitura.
    const asOf = rows.reduce((latest, r) => (r.asOf > latest ? r.asOf : latest), rows[0]?.asOf ?? deps.now());
    return {
      items: rows.map((row) => {
        const { essayId, status, failure, createdAt } = toEssayView(row);
        return { essayId, status, failure, createdAt };
      }),
      nextBefore: rows.length === limit && last ? last.createdAt.toISOString() : null,
      asOf: asOf.toISOString(),
    };
  };
}
