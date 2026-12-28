import { and, asc, desc, eq, gt, isNotNull, max, sql } from 'drizzle-orm';

import type { ContentReadModelWriter, ContentReadStore } from '../../application/ports/content-read-models.port.ts';
import type { Executor } from './database.ts';
import { contentAssetView, essayThemeView, examPaperView, questionView } from './schema-content.ts';

export function contentReadModelWriter(db: Executor): ContentReadModelWriter {
  /** Quem chama já bloqueou a linha do item, com a versão mais nova. */
  const replaceAssets = async (ownerId: string, assetIds: string[]) => {
    await db.delete(contentAssetView).where(eq(contentAssetView.ownerId, ownerId));
    if (assetIds.length > 0) await db.insert(contentAssetView).values(assetIds.map((assetId) => ({ assetId, ownerId })));
  };

  return {
    async upsertEssayThemeView({ id, version, ...fields }, assetIds) {
      const values = { ...fields, contentVersion: version, asOf: sql`now()` };
      const applied = await db
        .insert(essayThemeView)
        .values({ id, ...values })
        .onConflictDoUpdate({
          target: essayThemeView.id,
          set: values,
          setWhere: sql`${essayThemeView.aggregateVersion} < excluded.aggregate_version`,
        })
        .returning({ id: essayThemeView.id });
      if (applied.length === 0) return false;
      await replaceAssets(id, assetIds);
      return true;
    },

    async replaceExamPaperView(paper, questions, assetIds) {
      const { id, version, exam, year, application, stage, durationMinutes, questionCount, complete, status, aggregateVersion } = paper;
      const values = {
        ...{ exam, year, application, stage, durationMinutes, questionCount, complete, status, aggregateVersion },
        contentVersion: version,
        asOf: sql`now()`,
      };
      const applied = await db
        .insert(examPaperView)
        .values({ id, ...values })
        .onConflictDoUpdate({
          target: examPaperView.id,
          set: values,
          setWhere: sql`${examPaperView.aggregateVersion} < excluded.aggregate_version`,
        })
        .returning({ id: examPaperView.id });
      if (applied.length === 0) return false;
      // A linha da prova, já bloqueada acima, garante que só a versão mais nova troca as questões.
      await db.delete(questionView).where(eq(questionView.paperId, id));
      if (questions.length > 0) await db.insert(questionView).values(questions.map((q) => ({ ...q, asOf: sql`now()` })));
      await replaceAssets(id, assetIds);
      return true;
    },
  };
}

/** Na porta, `version` é a versão do conteúdo. */
const toRow = <T extends { contentVersion: number }>({ contentVersion, ...row }: T) => ({ ...row, version: contentVersion });

const offeredAsMockExam = and(eq(examPaperView.status, 'published'), eq(examPaperView.complete, true));

export function contentReadStore(db: Executor): ContentReadStore {
  return {
    async essayThemes(exam) {
      const rows = await db
        .select()
        .from(essayThemeView)
        .where(and(eq(essayThemeView.exam, exam), eq(essayThemeView.status, 'published')))
        .orderBy(desc(essayThemeView.year), asc(essayThemeView.application), asc(essayThemeView.position));
      return rows.map(toRow);
    },

    async essayTheme(id) {
      const [row] = await db
        .select()
        .from(essayThemeView)
        .where(and(eq(essayThemeView.id, id), eq(essayThemeView.status, 'published')));
      return row ? toRow(row) : null;
    },

    async examPapers(exam) {
      const rows = await db
        .select()
        .from(examPaperView)
        .where(and(eq(examPaperView.exam, exam), offeredAsMockExam))
        .orderBy(desc(examPaperView.year), asc(examPaperView.application), asc(examPaperView.stage));
      return rows.map(toRow);
    },

    async examPaper(id) {
      const [row] = await db
        .select()
        .from(examPaperView)
        .where(and(eq(examPaperView.id, id), offeredAsMockExam));
      return row ? toRow(row) : null;
    },

    async paperQuestions(paperId) {
      return db.select().from(questionView).where(eq(questionView.paperId, paperId)).orderBy(asc(questionView.sortKey));
    },

    async practiceQuestions({ exam, area, topicId, after, limit }) {
      return db
        .select()
        .from(questionView)
        .where(
          and(
            eq(questionView.exam, exam),
            isNotNull(questionView.correctOption),
            area ? eq(questionView.area, area) : undefined,
            topicId ? eq(questionView.topicId, topicId) : undefined,
            after ? gt(questionView.sortKey, after) : undefined,
          ),
        )
        .orderBy(asc(questionView.sortKey))
        .limit(limit);
    },

    async topics(exam, subject) {
      const rows = await db
        .select({ topicId: questionView.topicId, subject: questionView.subject, name: questionView.topicName, asOf: max(questionView.asOf) })
        .from(questionView)
        .where(and(eq(questionView.exam, exam), isNotNull(questionView.correctOption), subject ? eq(questionView.subject, subject) : undefined))
        .groupBy(questionView.topicId, questionView.subject, questionView.topicName)
        .orderBy(asc(questionView.subject), asc(questionView.topicName));
      // Só é tema de estudo o que tem os três campos; a maioria das questões entra sem classificação.
      return rows.flatMap(({ topicId, subject: s, name, asOf }) => (topicId && s && name && asOf ? [{ topicId, subject: s, name, asOf }] : []));
    },

    async isAssetPublished(assetId) {
      const rows = await db.select({ assetId: contentAssetView.assetId }).from(contentAssetView).where(eq(contentAssetView.assetId, assetId)).limit(1);
      return rows.length > 0;
    },
  };
}
