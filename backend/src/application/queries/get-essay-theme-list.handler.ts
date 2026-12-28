import type { ContentReadStore } from '../ports/content-read-models.port.ts';
import { toEssayTheme } from './get-essay-theme.handler.ts';
import { latestAsOf } from './latest-as-of.ts';

import type { EssayThemeListView } from '@contracts/queries/get-essay-theme-list.query.ts';
import type { ExamId } from '@contracts/queries/get-study-profile.query.ts';

export function makeGetEssayThemeListHandler(deps: { reads: ContentReadStore; now: () => Date }) {
  return async (exam: ExamId): Promise<EssayThemeListView> => {
    const rows = await deps.reads.essayThemes(exam);
    return { items: rows.map(toEssayTheme), asOf: latestAsOf(rows, deps.now()) };
  };
}
