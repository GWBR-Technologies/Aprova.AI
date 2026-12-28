import { NotFound } from '../errors.ts';
import type { ContentReadStore, EssayThemeViewRow } from '../ports/content-read-models.port.ts';

import type { EssayTheme, EssayThemeView } from '@contracts/queries/get-essay-theme.query.ts';

export function toEssayTheme(row: EssayThemeViewRow): EssayTheme {
  return {
    themeId: row.id,
    exam: row.exam,
    year: row.year,
    application: row.application,
    position: row.position,
    title: row.title,
    genre: row.genre,
  };
}

export function makeGetEssayThemeHandler(deps: { reads: ContentReadStore }) {
  return async (themeId: string): Promise<EssayThemeView> => {
    const row = await deps.reads.essayTheme(themeId);
    if (!row) throw new NotFound();
    return {
      ...toEssayTheme(row),
      instructions: row.instructions,
      supportTexts: row.supportTexts,
      supportTextsOmitted: row.supportTextsOmitted,
      sourceUrl: row.sourceUrl,
      credit: row.credit,
      version: row.version,
      asOf: row.asOf.toISOString(),
    };
  };
}
