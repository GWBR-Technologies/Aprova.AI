import { and, eq, getTableColumns } from 'drizzle-orm';

import type { EssayThemeCatalog } from '../../application/ports/essay-theme.port.ts';
import type { Executor } from './database.ts';
import { essayThemes } from './schema-content.ts';

// Na porta, `version` é a versão do conteúdo; a do agregado só interessa ao projetor.
const { version, contentVersion, ...columns } = getTableColumns(essayThemes);
const selection = { ...columns, version: contentVersion, aggregateVersion: version };

export function essayThemeCatalog(db: Executor): EssayThemeCatalog {
  return {
    async findPublished(id) {
      const [row] = await db
        .select(selection)
        .from(essayThemes)
        .where(and(eq(essayThemes.id, id), eq(essayThemes.status, 'published')));
      return row ?? null;
    },

    async find(id) {
      const [row] = await db.select(selection).from(essayThemes).where(eq(essayThemes.id, id));
      return row ?? null;
    },
  };
}
