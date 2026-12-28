import { eq, getTableColumns, inArray, sql } from 'drizzle-orm';

import type { ContentChangesStore } from '../../application/ports/content-changes.port.ts';
import { toContentRow } from './content-read-models.repository.ts';
import type { Executor } from './database.ts';
import { contentRevision, examPaperView, questionRemovalView, questionView } from './schema-content.ts';

type Change = { kind: 'removed-paper' | 'removed-question' | 'paper' | 'question'; id: string; key: string };

export function contentChangesStore(db: Executor): ContentChangesStore {
  return {
    async current() {
      const [row] = await db.select({ revision: contentRevision.revision, asOf: contentRevision.asOf }).from(contentRevision);
      return row ?? { revision: 0, asOf: new Date() };
    },

    async changes({ since, after, limit }) {
      // Na mesma revisão, as retiradas e as provas vêm antes das questões.
      const { rows } = await db.execute<Change>(sql`
        SELECT kind, id, key
        FROM (
          SELECT kind, id, lpad(revision::text, 15, '0') || '-' || position || '-' || id AS key
          FROM (
            SELECT CASE status WHEN 'published' THEN 'paper' ELSE 'removed-paper' END AS kind, CASE status WHEN 'published' THEN 2 ELSE 0 END AS position, id, revision
            FROM ${examPaperView}
            UNION ALL
            SELECT 'removed-question', 1, removal.question_id, removal.revision
            FROM ${questionRemovalView} removal
            JOIN ${examPaperView} paper ON paper.id = removal.paper_id AND paper.status = 'published'
            UNION ALL
            SELECT 'question', 3, id, revision FROM ${questionView}
          ) items
          WHERE revision > ${since} AND (${since}::bigint > 0 OR kind IN ('paper', 'question'))
        ) changes
        WHERE ${after}::text IS NULL OR key COLLATE "C" > ${after}
        ORDER BY key COLLATE "C"
        LIMIT ${limit}`);
      const idsOf = (kind: Change['kind']) => rows.filter((r) => r.kind === kind).map((r) => r.id);
      const [paperIds, questionIds] = [idsOf('paper'), idsOf('question')];

      const papers = await db
        .select({
          ...getTableColumns(examPaperView),
          requiresConnection: sql<boolean>`EXISTS (SELECT 1 FROM ${questionView} WHERE ${eq(questionView.paperId, examPaperView.id)} AND ${questionView.requiresConnection})`,
        })
        .from(examPaperView)
        .where(inArray(examPaperView.id, paperIds));
      const questions = await db.select().from(questionView).where(inArray(questionView.id, questionIds));
      const position = new Map(rows.map((r, i) => [r.id, i]));
      return {
        papers: papers.map(toContentRow),
        questions: questions.sort((a, b) => (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0)),
        removedPaperIds: idsOf('removed-paper'),
        removedQuestionIds: idsOf('removed-question'),
        nextAfter: rows.length === limit ? (rows.at(-1)?.key ?? null) : null,
      };
    },
  };
}
