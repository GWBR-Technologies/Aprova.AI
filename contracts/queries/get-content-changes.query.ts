import type { ContentSchemaVersion, PackPaper, PackQuestion, PackTopic } from '../content/content-pack.ts';

/** GET /v1/content/changes?since=&schema=&after=&limit= */
export type ContentChangesRequest = {
  since: number; // revisão que o app tem; 0 baixa tudo
  schema: ContentSchemaVersion;
  after?: string; // nextAfter da página anterior
  limit?: number; // de 1 a 200; padrão 100 itens
};

export type ContentChangesView = {
  schemaVersion: ContentSchemaVersion;
  reset: boolean; // true: a revisão do app não serve; apague o acervo local e aplique tudo
  revision: number; // o app só grava depois de aplicar a última página
  papers: PackPaper[]; // novas ou alteradas
  questions: PackQuestion[]; // novas ou alteradas
  topics: PackTopic[];
  removedPaperIds: string[]; // retiradas: apagar junto as questões delas
  removedQuestionIds: string[];
  nextAfter: string | null; // cursor opaco
  asOf: string; // ISO 8601 em UTC
};
