import { and, asc, desc, eq, getTableColumns, inArray, sql } from 'drizzle-orm';

import type { ExamPaperCatalog } from '../../application/ports/exam-paper.port.ts';
import type { Executor } from './database.ts';
import { answerKeys, examPapers, questions, topics } from './schema-content.ts';

import type { OptionId } from '@contracts/queries/get-exam-paper-questions.query.ts';

// Na porta, `version` é a versão do conteúdo; a do agregado só interessa ao projetor.
const { version, contentVersion, ...paperColumns } = getTableColumns(examPapers);
const paperSelection = { ...paperColumns, version: contentVersion, aggregateVersion: version };

const currentKey = { correctOption: answerKeys.correctOption, answerKeyVersion: answerKeys.version };

export function examPaperCatalog(db: Executor): ExamPaperCatalog {
  const selectPaper = (id: string) => db.select(paperSelection).from(examPapers).where(eq(examPapers.id, id));

  return {
    async find(id) {
      const [row] = await selectPaper(id);
      return row ?? null;
    },

    async lockForGrading(id) {
      const [row] = await selectPaper(id).for('share');
      return row ?? null;
    },

    // DISTINCT ON com a versão em ordem decrescente fica com o gabarito vigente de cada questão.
    async publishedQuestions(paperId) {
      return db
        .selectDistinctOn([questions.id], { ...getTableColumns(questions), topicName: topics.name, ...currentKey })
        .from(questions)
        .innerJoin(answerKeys, eq(answerKeys.questionId, questions.id))
        .leftJoin(topics, eq(topics.id, questions.topicId))
        .where(and(eq(questions.paperId, paperId), eq(questions.published, true)))
        .orderBy(questions.id, desc(answerKeys.version));
    },

    async gradableQuestions(paperId) {
      return db
        .selectDistinctOn([questions.id], {
          id: questions.id,
          number: questions.number,
          foreignLanguage: questions.foreignLanguage,
          area: questions.area,
          published: questions.published,
          ...currentKey,
        })
        .from(questions)
        .innerJoin(answerKeys, eq(answerKeys.questionId, questions.id))
        .where(eq(questions.paperId, paperId))
        .orderBy(questions.id, desc(answerKeys.version));
    },

    async lockAnswered(questionIds) {
      if (questionIds.length === 0) return [];
      // Um parâmetro só: a reconstrução passa de uma vez todas as questões do aluno.
      const answered = sql`${questions.id} = ANY(${sql.param(questionIds)}::uuid[])`;
      const paperIds = db.select({ id: questions.paperId }).from(questions).where(answered);
      await db.select({ id: examPapers.id }).from(examPapers).where(inArray(examPapers.id, paperIds)).orderBy(asc(examPapers.id)).for('share');
      // Comando à parte: só enxerga um gabarito confirmado enquanto o bloqueio era esperado quem lê depois dele.
      return db
        .selectDistinctOn([questions.id], { id: questions.id, exam: examPapers.exam, area: questions.area, subject: questions.subject, ...currentKey })
        .from(questions)
        .innerJoin(examPapers, eq(examPapers.id, questions.paperId))
        .innerJoin(answerKeys, eq(answerKeys.questionId, questions.id))
        .where(answered)
        .orderBy(questions.id, desc(answerKeys.version));
    },

    async answerableOptions(questionId, answerKeyVersion) {
      const [row] = await db
        .select({ options: sql<OptionId[]>`jsonb_path_query_array(${questions.options}, '$[*].id')` })
        .from(questions)
        .innerJoin(examPapers, eq(examPapers.id, questions.paperId))
        .innerJoin(answerKeys, and(eq(answerKeys.questionId, questions.id), eq(answerKeys.version, answerKeyVersion)))
        .where(and(eq(questions.id, questionId), eq(questions.published, true), eq(examPapers.status, 'published')));
      return row?.options ?? null;
    },
  };
}
