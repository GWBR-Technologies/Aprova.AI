import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

import type { ContentDraft } from '../../application/ports/content-admin.port.ts';
import type { ContentStatus } from '../../application/ports/essay-theme.port.ts';
import { read, users, write } from './schema-base.ts';

import type { ContentBlock, ForeignLanguage, OptionId, Question } from '@contracts/queries/get-exam-paper-questions.query.ts';
import type { ExamId, StudyArea } from '@contracts/queries/get-study-profile.query.ts';

const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

// O acervo só tem o que foi publicado. O que ainda está em carga ou em revisão fica em content_drafts,
// então uma versão nova em preparo nunca altera o que o aluno vê.
export const contentDrafts = write.table(
  'content_drafts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(), // identifica a prova ou o tema entre cargas
    contentVersion: integer('content_version').notNull(), // informada no arquivo
    content: jsonb('content').$type<ContentDraft>().notNull(),
    contentHash: text('content_hash').notNull(), // SHA-256 do JSON canônico
    importedBy: text('imported_by').notNull(),
    importedAt: timestamptz('imported_at').notNull(),
    reviewedBy: text('reviewed_by'),
    reviewedAt: timestamptz('reviewed_at'),
    publishedAt: timestamptz('published_at'),
  },
  (t) => [check('content_drafts_reviewer_check', sql`${t.reviewedBy} <> ${t.importedBy}`)],
);

const themeColumns = () => ({
  exam: text('exam').$type<ExamId>().notNull(),
  year: integer('year').notNull(),
  application: text('application').notNull(),
  position: integer('position').notNull(),
  title: text('title').notNull(),
  genre: text('genre').notNull(),
  instructions: jsonb('instructions').$type<ContentBlock[]>().notNull(),
  supportTexts: jsonb('support_texts').$type<ContentBlock[]>().notNull(), // só os de licença liberada
  supportTextsOmitted: boolean('support_texts_omitted').notNull(),
  sourceUrl: text('source_url').notNull(),
  credit: text('credit').notNull(),
  contentVersion: integer('content_version').notNull(),
  status: text('status').$type<ContentStatus>().notNull(),
});

export const essayThemes = write.table(
  'essay_themes',
  { id: uuid('id').primaryKey().defaultRandom(), ...themeColumns(), version: integer('version').notNull().default(1), updatedAt: timestamptz('updated_at').notNull() },
  (t) => [
    unique().on(t.exam, t.year, t.application, t.position),
    check('essay_themes_status_check', sql`${t.status} IN ('published', 'withdrawn')`),
  ],
);

/** Lista fechada: a carga só aceita temas de estudo que já estejam aqui. */
export const topics = write.table(
  'topics',
  { id: uuid('id').primaryKey().defaultRandom(), subject: text('subject').notNull(), name: text('name').notNull() },
  (t) => [unique().on(t.subject, t.name)],
);

const paperColumns = () => ({
  exam: text('exam').$type<ExamId>().notNull(),
  year: integer('year').notNull(),
  application: text('application').notNull(),
  stage: text('stage').notNull(),
  durationMinutes: integer('duration_minutes').notNull(),
  questionCount: integer('question_count').notNull(),
  complete: boolean('complete').notNull(), // só prova completa é oferecida como simulado
  contentVersion: integer('content_version').notNull(),
  status: text('status').$type<ContentStatus>().notNull(),
});

export const examPapers = write.table(
  'exam_papers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ...paperColumns(),
    booklet: text('booklet').notNull(), // caderno de origem: a ordem das questões muda entre eles
    retrievedAt: timestamptz('retrieved_at').notNull(),
    version: integer('version').notNull().default(1),
    updatedAt: timestamptz('updated_at').notNull(),
  },
  (t) => [
    unique().on(t.exam, t.year, t.application, t.stage),
    check('exam_papers_status_check', sql`${t.status} IN ('published', 'withdrawn')`),
  ],
);

const questionColumns = () => ({
  number: integer('number').notNull(),
  foreignLanguage: text('foreign_language').$type<ForeignLanguage>(),
  area: text('area').$type<StudyArea>().notNull(),
  subject: text('subject'),
  statement: jsonb('statement').$type<ContentBlock[]>().notNull(),
  options: jsonb('options').$type<Question['options']>().notNull(),
  explanation: jsonb('explanation').$type<ContentBlock[]>(),
  sourceUrl: text('source_url').notNull(),
  credit: text('credit').notNull(),
});

export const questions = write.table(
  'questions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ...questionColumns(),
    paperId: uuid('paper_id')
      .notNull()
      .references(() => examPapers.id),
    topicId: uuid('topic_id').references(() => topics.id),
    explanationAuthor: text('explanation_author'),
    explanationReviewer: text('explanation_reviewer'),
    published: boolean('published').notNull(), // false: saiu numa versão nova; fica por causa das respostas
  },
  (t) => [
    unique().on(t.paperId, t.number, t.foreignLanguage).nullsNotDistinct(),
    check('questions_foreign_language_check', sql`${t.foreignLanguage} IN ('en', 'es')`),
  ],
);

/** Só recebe inserções: uma correção do gabarito é uma versão nova. */
export const answerKeys = write.table(
  'answer_keys',
  {
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id),
    version: integer('version').notNull(),
    correctOption: text('correct_option').$type<OptionId>(), // nulo: questão anulada
    officialStatus: text('official_status').$type<'preliminary' | 'final'>().notNull(),
    sourceUrl: text('source_url').notNull(),
    createdAt: timestamptz('created_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.questionId, t.version] }),
    check('answer_keys_correct_option_check', sql`${t.correctOption} IN ('A', 'B', 'C', 'D', 'E')`),
  ],
);

// Substitui write.question_answers, que guardava o payload livre e deixa de receber linhas.
export const practiceAnswers = write.table(
  'practice_answers',
  {
    id: uuid('id').primaryKey(), // igual ao commandId
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    questionId: uuid('question_id').notNull(),
    selectedOption: text('selected_option').$type<OptionId>().notNull(),
    answerKeyVersion: integer('answer_key_version').notNull(),
    answeredAt: timestamptz('answered_at').notNull(),
  },
  (t) => [
    foreignKey({
      name: 'practice_answers_answer_key_fk',
      columns: [t.questionId, t.answerKeyVersion],
      foreignColumns: [answerKeys.questionId, answerKeys.version],
    }),
    index('practice_answers_user').on(t.userId, t.questionId),
  ],
);

// Um item retirado continua na projeção, com a versão dele, para que um evento atrasado não o traga de volta.
export const essayThemeView = read.table(
  'essay_theme_view',
  { id: uuid('id').primaryKey(), ...themeColumns(), aggregateVersion: integer('aggregate_version').notNull(), asOf: timestamptz('as_of').notNull() },
  (t) => [index('essay_theme_view_list').on(t.exam, t.year.desc())],
);

// Revisão do acervo de provas publicado, numa linha só. O bloqueio dela põe as publicações em fila, então
// quem recebeu uma revisão já recebeu tudo o que mudou até ela.
export const contentRevision = read.table(
  'content_revision',
  { id: integer('id').primaryKey(), revision: bigint('revision', { mode: 'number' }).notNull(), asOf: timestamptz('as_of').notNull() },
  (t) => [check('content_revision_single_row', sql`${t.id} = 1`)],
);

/** Revisão em que o item mudou pela última vez. */
const revisionColumn = () => bigint('revision', { mode: 'number' }).notNull();

export const examPaperView = read.table(
  'exam_paper_view',
  {
    id: uuid('id').primaryKey(),
    ...paperColumns(),
    aggregateVersion: integer('aggregate_version').notNull(),
    revision: revisionColumn(),
    asOf: timestamptz('as_of').notNull(),
  },
  (t) => [index('exam_paper_view_list').on(t.exam, t.year.desc())],
);

export const questionView = read.table(
  'question_view',
  {
    id: uuid('id').primaryKey(),
    ...questionColumns(),
    paperId: uuid('paper_id').notNull(),
    topicId: uuid('topic_id'),
    topicName: text('topic_name'),
    exam: text('exam').$type<ExamId>().notNull(),
    year: integer('year').notNull(),
    stage: text('stage').notNull(),
    correctOption: text('correct_option').$type<OptionId>(), // nulo: questão anulada
    answerKeyVersion: integer('answer_key_version').notNull(),
    sortKey: text('sort_key').notNull(), // ordem do treino e cursor da paginação
    requiresConnection: boolean('requires_connection').notNull(), // imagem no enunciado ou nas alternativas
    revision: revisionColumn(),
    asOf: timestamptz('as_of').notNull(),
  },
  (t) => [index('question_view_paper').on(t.paperId), index('question_view_practice').on(t.exam, t.sortKey)],
);

// Questões que já foram publicadas e saíram, para o app apagar a cópia dele.
export const questionRemovalView = read.table('question_removal_view', {
  questionId: uuid('question_id').primaryKey(),
  paperId: uuid('paper_id').notNull(),
  revision: revisionColumn(),
});

// Quais imagens cada prova ou tema publicado usa. Uma imagem sem linha aqui não é servida.
export const contentAssetView = read.table(
  'content_asset_view',
  {
    assetId: text('asset_id').notNull(), // SHA-256 do arquivo, em hexadecimal
    ownerId: uuid('owner_id').notNull(), // prova ou tema
  },
  (t) => [primaryKey({ columns: [t.assetId, t.ownerId] }), index('content_asset_view_owner').on(t.ownerId)],
);

// Estado de cada questão que o aluno já respondeu, refeito a partir de todas as respostas (§11.1 do guia).
// Área e matéria são copiadas: as contagens continuam depois que a prova é retirada.
export const questionProgress = read.table(
  'question_progress',
  {
    userId: uuid('user_id').notNull(),
    questionId: uuid('question_id').notNull(),
    exam: text('exam').$type<ExamId>().notNull(),
    area: text('area').$type<StudyArea>().notNull(),
    subject: text('subject'),
    selectedOption: text('selected_option').$type<OptionId>().notNull(), // da última resposta
    answeredAt: timestamptz('answered_at').notNull(),
    correct: boolean('correct'), // nulo: questão anulada, que não conta
    streak: integer('streak').notNull(),
    timesWrong: integer('times_wrong').notNull(),
    lastWrongAt: timestamptz('last_wrong_at'),
    dueOn: date('due_on', { mode: 'string' }), // em America/Sao_Paulo; nulo: fora da fila de revisão
    answerKeyVersion: integer('answer_key_version').notNull(),
    asOf: timestamptz('as_of').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.questionId] }), index('question_progress_question').on(t.questionId)],
);
