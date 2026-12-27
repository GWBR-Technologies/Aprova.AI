import type { ContentReadStore, EssayThemeViewRow } from '../../src/application/ports/content-read-models.port.ts';
import type { EssayThemeRecord } from '../../src/application/ports/essay-theme.port.ts';
import type { Tx } from '../../src/application/ports/unit-of-work.port.ts';

// Parte do acervo no dublê em memória.

export type ContentState = {
  essayThemes: Map<string, EssayThemeRecord>;
  essayThemeView: Map<string, EssayThemeViewRow>;
};

export const emptyContentState = (): ContentState => ({ essayThemes: new Map(), essayThemeView: new Map() });

/** Tema inventado, só para teste: não vem de prova nenhuma. */
export const exampleTheme = (over: Partial<EssayThemeRecord> & { id: string }): EssayThemeRecord => ({
  version: 1,
  exam: 'enem',
  year: 2020,
  application: 'regular',
  position: 1,
  title: 'EXEMPLO: tema inventado para teste',
  genre: 'dissertativo-argumentativo',
  instructions: [{ kind: 'text', text: 'EXEMPLO: instruções inventadas.' }],
  supportTexts: [],
  supportTextsOmitted: false,
  sourceUrl: 'https://exemplo.invalid/prova',
  credit: 'EXEMPLO',
  status: 'published',
  aggregateVersion: 1,
  ...over,
});

export function bindContent(s: ContentState, now: () => Date): Pick<Tx, 'essayThemes' | 'contentReadModels'> {
  return {
    essayThemes: {
      async findPublished(id) {
        const theme = s.essayThemes.get(id);
        return theme?.status === 'published' ? theme : null;
      },
      async find(id) {
        return s.essayThemes.get(id) ?? null;
      },
    },
    contentReadModels: {
      async upsertEssayThemeView(theme) {
        if ((s.essayThemeView.get(theme.id)?.aggregateVersion ?? 0) >= theme.aggregateVersion) return false;
        s.essayThemeView.set(theme.id, { ...theme, asOf: now() });
        return true;
      },
    },
  };
}

export const contentReadStoreOf = (state: () => ContentState): ContentReadStore => ({
  async essayThemes(exam) {
    return [...state().essayThemeView.values()]
      .filter((t) => t.exam === exam && t.status === 'published')
      .sort((a, b) => b.year - a.year || a.application.localeCompare(b.application) || a.position - b.position);
  },
  async essayTheme(id) {
    const theme = state().essayThemeView.get(id);
    return theme?.status === 'published' ? theme : null;
  },
});
