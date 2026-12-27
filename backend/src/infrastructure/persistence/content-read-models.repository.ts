import { and, asc, desc, eq, sql } from 'drizzle-orm';

import type { ContentReadModelWriter, ContentReadStore, EssayThemeViewRow } from '../../application/ports/content-read-models.port.ts';
import type { Executor } from './database.ts';
import { essayThemeView } from './schema-content.ts';

export function contentReadModelWriter(db: Executor): ContentReadModelWriter {
  return {
    async upsertEssayThemeView({ id, version, ...fields }) {
      const values = { ...fields, contentVersion: version, asOf: sql`now()` };
      const applied = await db
        .insert(essayThemeView)
        .values({ id, ...values })
        .onConflictDoUpdate({
          target: essayThemeView.id,
          set: values,
          setWhere: sql`${essayThemeView.aggregateVersion} < excluded.aggregate_version`,
        })
        .returning({ id: essayThemeView.id });
      return applied.length > 0;
    },
  };
}

const toThemeRow = ({ contentVersion, ...row }: typeof essayThemeView.$inferSelect): EssayThemeViewRow => ({ ...row, version: contentVersion });

export function contentReadStore(db: Executor): ContentReadStore {
  return {
    async essayThemes(exam) {
      const rows = await db
        .select()
        .from(essayThemeView)
        .where(and(eq(essayThemeView.exam, exam), eq(essayThemeView.status, 'published')))
        .orderBy(desc(essayThemeView.year), asc(essayThemeView.application), asc(essayThemeView.position));
      return rows.map(toThemeRow);
    },

    async essayTheme(id) {
      const [row] = await db
        .select()
        .from(essayThemeView)
        .where(and(eq(essayThemeView.id, id), eq(essayThemeView.status, 'published')));
      return row ? toThemeRow(row) : null;
    },
  };
}
