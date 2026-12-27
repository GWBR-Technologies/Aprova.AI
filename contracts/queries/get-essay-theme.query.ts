import type { ContentBlock } from './get-exam-paper-questions.query.ts';
import type { ExamId } from './get-study-profile.query.ts';

export type EssayTheme = {
  themeId: string;
  exam: ExamId;
  year: number;
  application: string;
  position: number; // uma prova pode trazer mais de uma proposta
  title: string;
  genre: string;
};

export type EssayThemeView = EssayTheme & {
  instructions: ContentBlock[];
  supportTexts: ContentBlock[];
  supportTextsOmitted: boolean; // true: a prova tem textos de apoio sem licença liberada; mostrar o link
  sourceUrl: string; // prova oficial
  credit: string; // atribuição que a tela precisa mostrar
  version: number; // versão do conteúdo publicado
  asOf: string; // ISO 8601 em UTC
};
