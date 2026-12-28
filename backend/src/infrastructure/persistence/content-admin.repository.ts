import { and, desc, eq, sql } from 'drizzle-orm';

import type {
  ContentAdminUnitOfWork,
  ContentDraft,
  ContentDraftRepository,
  ContentLibrary,
  ExamPaperDraft,
} from '../../application/ports/content-admin.port.ts';
import type { Database, Executor } from './database.ts';
import { outboxRepository } from './outbox.repository.ts';
import { answerKeys, contentDrafts, essayThemes, examPapers, questions, topics } from './schema-content.ts';
import { mockExams } from './schema.ts';
import { withoutQueryParams } from './unit-of-work.ts';

function contentDraftRepository(db: Executor): ContentDraftRepository {
  return {
    async lock(slug) {
      const [row] = await db.select().from(contentDrafts).where(eq(contentDrafts.slug, slug)).for('update');
      return row ?? null;
    },

    async save({ draft, hash }, importedBy, importedAt) {
      const values = {
        ...{ contentVersion: draft.contentVersion, content: draft, contentHash: hash, importedBy, importedAt },
        ...{ reviewedBy: null, reviewedAt: null, publishedAt: null },
      };
      await db
        .insert(contentDrafts)
        .values({ slug: draft.slug, ...values })
        .onConflictDoUpdate({ target: contentDrafts.slug, set: values });
    },

    async markReviewed(slug, reviewedBy, reviewedAt) {
      await db.update(contentDrafts).set({ reviewedBy, reviewedAt }).where(eq(contentDrafts.slug, slug));
    },

    async markPublished(slug, publishedAt) {
      await db.update(contentDrafts).set({ publishedAt }).where(eq(contentDrafts.slug, slug));
    },
  };
}

function contentLibrary(db: Executor): ContentLibrary {
  const samePaper = (p: Pick<ExamPaperDraft, 'exam' | 'year' | 'application' | 'stage'>) =>
    and(eq(examPapers.exam, p.exam), eq(examPapers.year, p.year), eq(examPapers.application, p.application), eq(examPapers.stage, p.stage));

  return {
    async addTopics(list) {
      if (list.length === 0) return 0;
      const added = await db.insert(topics).values(list).onConflictDoNothing().returning({ id: topics.id });
      return added.length;
    },

    async topicId(subject, name) {
      const [row] = await db.select({ id: topics.id }).from(topics).where(and(eq(topics.subject, subject), eq(topics.name, name)));
      return row?.id ?? null;
    },

    async bookletOf(paper) {
      const [row] = await db.select({ booklet: examPapers.booklet }).from(examPapers).where(samePaper(paper));
      return row?.booklet ?? null;
    },

    async savePaper({ version, ...paper }, at) {
      const values = { ...paper, contentVersion: version, status: 'published' as const, updatedAt: at };
      const [row] = await db
        .insert(examPapers)
        .values(values)
        .onConflictDoUpdate({
          target: [examPapers.exam, examPapers.year, examPapers.application, examPapers.stage],
          set: { ...values, version: sql`${examPapers.version} + 1` },
        })
        .returning({ id: examPapers.id, aggregateVersion: examPapers.version });
      return saved(row);
    },

    async replaceQuestions(paperId, released, at) {
      await db.update(questions).set({ published: false }).where(eq(questions.paperId, paperId));
      let correctOptionChanged = false;
      for (const { answerKey, explanation, topicId, number, foreignLanguage, area, subject, statement, options, sourceUrl, credit } of released) {
        const values = {
          ...{ paperId, number, foreignLanguage, area, subject, topicId, statement, options, sourceUrl, credit, published: true },
          explanation: explanation?.content ?? null,
          explanationAuthor: explanation?.author ?? null,
          explanationReviewer: explanation?.reviewer ?? null,
        };
        const [question] = await db
          .insert(questions)
          .values(values)
          .onConflictDoUpdate({ target: [questions.paperId, questions.number, questions.foreignLanguage], set: values })
          .returning({ id: questions.id });
        const questionId = question?.id ?? fail();

        const [current] = await db
          .select()
          .from(answerKeys)
          .where(eq(answerKeys.questionId, questionId))
          .orderBy(desc(answerKeys.version))
          .limit(1);
        const changedOption = current !== undefined && current.correctOption !== answerKey.correctOption;
        const unchanged =
          current !== undefined && !changedOption && current.officialStatus === answerKey.officialStatus && current.sourceUrl === answerKey.sourceUrl;
        if (unchanged) continue;
        await db.insert(answerKeys).values({ questionId, version: (current?.version ?? 0) + 1, ...answerKey, createdAt: at });
        correctOptionChanged ||= changedOption;
      }
      return { correctOptionChanged };
    },

    async saveTheme({ version, ...theme }, at) {
      const values = { ...theme, contentVersion: version, status: 'published' as const, updatedAt: at };
      const [row] = await db
        .insert(essayThemes)
        .values(values)
        .onConflictDoUpdate({
          target: [essayThemes.exam, essayThemes.year, essayThemes.application, essayThemes.position],
          set: { ...values, version: sql`${essayThemes.version} + 1` },
        })
        .returning({ id: essayThemes.id, aggregateVersion: essayThemes.version });
      return saved(row);
    },

    async withdraw(content, at) {
      const [row] = await (content.kind === 'exam-paper' ? withdrawPaper(content, at) : withdrawTheme(content, at));
      return row ?? null;
    },

    async completedMockExams(paperId) {
      return db
        .select({ id: mockExams.id, userId: mockExams.userId, version: mockExams.version })
        .from(mockExams)
        .where(and(eq(sql`${mockExams.payload}->>'paperId'`, paperId), eq(mockExams.status, 'completed')));
    },
  };

  function withdrawPaper(paper: Extract<ContentDraft, { kind: 'exam-paper' }>, at: Date) {
    return db
      .update(examPapers)
      .set({ status: 'withdrawn', version: sql`${examPapers.version} + 1`, updatedAt: at })
      .where(and(samePaper(paper), eq(examPapers.status, 'published')))
      .returning({ id: examPapers.id, aggregateVersion: examPapers.version });
  }

  function withdrawTheme(theme: Extract<ContentDraft, { kind: 'essay-theme' }>, at: Date) {
    const { exam, year, application, position } = theme;
    return db
      .update(essayThemes)
      .set({ status: 'withdrawn', version: sql`${essayThemes.version} + 1`, updatedAt: at })
      .where(
        and(
          eq(essayThemes.exam, exam),
          eq(essayThemes.year, year),
          eq(essayThemes.application, application),
          eq(essayThemes.position, position),
          eq(essayThemes.status, 'published'),
        ),
      )
      .returning({ id: essayThemes.id, aggregateVersion: essayThemes.version });
  }
}

const saved = <T>(row: T | undefined): T => row ?? fail();

function fail(): never {
  throw new Error('O banco não devolveu a linha gravada');
}

export function contentAdminUnitOfWork(db: Database): ContentAdminUnitOfWork {
  return {
    async run(work) {
      try {
        return await db.transaction((tx) => work({ drafts: contentDraftRepository(tx), library: contentLibrary(tx), outbox: outboxRepository(tx) }));
      } catch (err) {
        throw withoutQueryParams(err);
      }
    },
  };
}
