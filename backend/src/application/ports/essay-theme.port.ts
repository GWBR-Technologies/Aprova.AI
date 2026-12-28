import type { ContentBlock } from '@contracts/queries/get-exam-paper-questions.query.ts';
import type { ExamId } from '@contracts/queries/get-study-profile.query.ts';

/** `withdrawn`: saiu das consultas, mas continua no banco por causa do que os alunos já enviaram. */
export type ContentStatus = 'published' | 'withdrawn';

export type EssayThemeRecord = {
  id: string;
  version: number; // versão do conteúdo
  exam: ExamId;
  year: number;
  application: string;
  position: number;
  title: string;
  genre: string;
  instructions: ContentBlock[];
  supportTexts: ContentBlock[]; // só os de licença liberada
  supportTextsOmitted: boolean; // true: a prova tem textos de apoio que não puderam ser publicados
  sourceUrl: string;
  credit: string;
  status: ContentStatus;
  aggregateVersion: number;
};

export interface EssayThemeCatalog {
  /** Para aceitar um envio: null também para tema retirado. */
  findPublished(id: string): Promise<EssayThemeRecord | null>;
  /** Para corrigir uma redação já enviada: devolve também o tema retirado. */
  find(id: string): Promise<EssayThemeRecord | null>;
}
