import type { ContentChanges, ContentChangesStore } from '../ports/content-changes.port.ts';
import type { QuestionViewRow } from '../ports/content-read-models.port.ts';
import { toExamPaper } from './get-exam-paper-list.handler.ts';
import { toQuestion } from './get-exam-paper-questions.handler.ts';

import type { ContentSchemaVersion, PackTopic } from '@contracts/content/content-pack.ts';
import type { ContentChangesRequest, ContentChangesView } from '@contracts/queries/get-content-changes.query.ts';

export const CONTENT_SCHEMA_VERSION: ContentSchemaVersion = 1;
const DEFAULT_LIMIT = 100;
const NOTHING: ContentChanges = { papers: [], questions: [], removedPaperIds: [], removedQuestionIds: [], nextAfter: null };

function topicsOf(questions: QuestionViewRow[]): PackTopic[] {
  const topics = questions.flatMap(({ topicId, subject, topicName: name }) => (topicId && subject && name ? [{ topicId, subject, name }] : []));
  return [...new Map(topics.map((t) => [t.topicId, t])).values()];
}

export function makeGetContentChangesHandler(deps: { reads: ContentChangesStore }) {
  return async ({ since, after, limit = DEFAULT_LIMIT }: Omit<ContentChangesRequest, 'schema'>): Promise<ContentChangesView> => {
    // Lida antes dos itens: o que for publicado no meio vem repetido no próximo pedido, e nunca se perde.
    const { revision, asOf } = await deps.reads.current();
    // Uma revisão que o servidor ainda não teve vem de outro histórico, como um banco restaurado de backup.
    const unknown = since > revision;
    const page = since === revision ? NOTHING : await deps.reads.changes({ since: unknown ? 0 : since, after: after ?? null, limit });
    return {
      schemaVersion: CONTENT_SCHEMA_VERSION,
      reset: unknown && !after, // só na primeira página, para o app não apagar o que acabou de aplicar
      revision,
      papers: page.papers.map(({ requiresConnection, ...paper }) => ({ ...toExamPaper(paper), mockExam: paper.complete, requiresConnection })),
      questions: page.questions.map((row) => {
        const { correctOption, answerKeyVersion, explanation, requiresConnection } = row;
        return { ...toQuestion(row), correctOption, answerKeyVersion, explanation, requiresConnection };
      }),
      topics: topicsOf(page.questions),
      removedPaperIds: page.removedPaperIds,
      removedQuestionIds: page.removedQuestionIds,
      nextAfter: page.nextAfter,
      asOf: asOf.toISOString(),
    };
  };
}
