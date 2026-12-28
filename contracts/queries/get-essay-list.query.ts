import type { EssayView } from './get-essay.query.ts';

export type EssayListRequest = {
  before?: string; // createdAt do último item recebido (ISO 8601), para a próxima página
  limit?: number; // de 1 a 100; padrão 20
};

/** Resumo de uma redação enviada; o resultado da correção vem só de GetEssay. */
export type EssayListItem = Pick<EssayView, 'essayId' | 'status' | 'failure' | 'createdAt'>;

export type EssayListView = {
  items: EssayListItem[]; // da mais recente para a mais antiga
  nextBefore: string | null; // null quando não há próxima página
  asOf: string; // ISO 8601 em UTC
};
