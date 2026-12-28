import type { EssayTheme } from './get-essay-theme.query.ts';

/** Temas publicados do vestibular, do mais recente para o mais antigo. */
export type EssayThemeListView = {
  items: EssayTheme[];
  asOf: string; // ISO 8601 em UTC
};
