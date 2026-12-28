import type { EssayThemeRecord } from './essay-theme.port.ts';

import type { ExamId } from '@contracts/queries/get-study-profile.query.ts';

export type EssayThemeViewRow = EssayThemeRecord & { asOf: Date };

export interface ContentReadModelWriter {
  /** Só aplica quando a versão do agregado é maior que a já projetada. */
  upsertEssayThemeView(theme: EssayThemeRecord): Promise<boolean>;
}

/** Leitura do acervo; devolve só o que está publicado. */
export interface ContentReadStore {
  essayThemes(exam: ExamId): Promise<EssayThemeViewRow[]>;
  essayTheme(id: string): Promise<EssayThemeViewRow | null>;
}
