import type { ExamPaperViewRow, QuestionViewRow } from './content-read-models.port.ts';

/** `revision` só cresce; 0 enquanto nada foi publicado. */
export type ContentRevision = { revision: number; asOf: Date };

export type ContentChanges = {
  papers: (ExamPaperViewRow & { requiresConnection: boolean })[];
  questions: QuestionViewRow[];
  removedPaperIds: string[];
  removedQuestionIds: string[]; // sem as de provas retiradas inteiras
  nextAfter: string | null;
};

/** Leitura das provas e questões publicadas pela revisão em que cada uma mudou. */
export interface ContentChangesStore {
  current(): Promise<ContentRevision>;
  /** O que mudou depois de `since`, da mudança mais antiga para a mais nova. Com `since` 0, só o que está publicado. */
  changes(page: { since: number; after: string | null; limit: number }): Promise<ContentChanges>;
}
