// Acervo publicado guardado no aparelho (spec de questões no app, §3 e §5). Começa pelo pacote que
// vem no app e recebe as diferenças do servidor. Não é dado do aluno: a exclusão da conta não o apaga.
import type { ContentPack, PackPaper, PackQuestion, PackTopic } from '@contracts/content/content-pack';
import type { ContentChangesView } from '@contracts/queries/get-content-changes.query';
import type { PracticeQuestion } from '@contracts/queries/get-practice-questions.query';
import type { ExamId, StudyArea } from '@contracts/queries/get-study-profile.query';

type SqlParam = string | number | null;

/** Subconjunto de `SQLiteDatabase` (expo-sqlite) de que o acervo precisa. */
export type LibraryDb = {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: SqlParam[]): Promise<unknown>;
  getAllAsync<T>(sql: string, params: SqlParam[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, params: SqlParam[]): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
};

/** O pacote que vem no app. A revisão é lida à parte, para o arquivo grande só ser lido quando muda. */
export type BundledContent = { revision: () => number; pack: () => ContentPack };

export const CONTENT_SCHEMA_VERSION = 1;

/** Prefixo das consultas ao acervo que uma sincronização invalida. */
export const contentQueryKey = ['content'] as const;

export const LIBRARY_SCHEMA = `
CREATE TABLE IF NOT EXISTS content_meta (key TEXT PRIMARY KEY, value INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS papers (
  paper_id    TEXT PRIMARY KEY,
  exam        TEXT NOT NULL,
  year        INTEGER NOT NULL,
  application TEXT NOT NULL,
  stage       TEXT NOT NULL,
  mock_exam   INTEGER NOT NULL,
  data        TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS questions (
  question_id         TEXT PRIMARY KEY,
  paper_id            TEXT NOT NULL,
  number              INTEGER NOT NULL,
  area                TEXT NOT NULL,
  topic_id            TEXT,
  requires_connection INTEGER NOT NULL,
  annulled            INTEGER NOT NULL,
  data                TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS questions_by_paper ON questions (paper_id, number);
CREATE INDEX IF NOT EXISTS questions_by_topic ON questions (topic_id);
CREATE TABLE IF NOT EXISTS topics (topic_id TEXT PRIMARY KEY, subject TEXT NOT NULL, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS incoming_papers AS SELECT * FROM papers WHERE 0;
CREATE TABLE IF NOT EXISTS incoming_questions AS SELECT * FROM questions WHERE 0;
CREATE TABLE IF NOT EXISTS incoming_topics AS SELECT * FROM topics WHERE 0;
`;

/** Onde um acervo inteiro é montado antes de substituir o atual. */
const STAGING = 'incoming_';

const tables = ['papers', 'questions', 'topics'] as const;

export type PracticeFilter = { exam: ExamId; area?: StudyArea; topicId?: string };

/** O que o treino precisa para andar pela lista sem carregar o texto de todas as questões. */
export type QuestionRef = { questionId: string; requiresConnection: boolean };

export type LibraryTopic = PackTopic & { total: number; requiringConnection: number };

export type LibraryPaper = { paper: PackPaper; questions: PackQuestion[] };

export type LibraryQuestion = PracticeQuestion & { exam: ExamId; requiresConnection: boolean };

/** O que uma lista mostra de uma questão, sem o texto dela. */
export type QuestionSummary = QuestionRef & {
  exam: ExamId;
  year: number;
  number: number;
  area: StudyArea;
  subject: string | null;
};

// Abaixo do limite de parâmetros de uma consulta do SQLite.
const IDS_PER_QUERY = 500;

const parse = <T>(row: { data: string }) => JSON.parse(row.data) as T;

export function createLibrary(db: LibraryDb, bundled: BundledContent) {
  let prepared: Promise<void> | null = null;
  // Uma gravação de cada vez: o pacote do app e as diferenças do servidor nunca se misturam.
  let writing: Promise<unknown> = Promise.resolve();

  function write<T>(task: () => Promise<T>): Promise<T> {
    const next = writing.then(task, task);
    writing = next;
    return next;
  }

  const readMeta = async (key: string) =>
    (await db.getFirstAsync<{ value: number }>('SELECT value FROM content_meta WHERE key = ?', [key]))?.value ?? 0;
  const writeMeta = (key: string, value: number) =>
    db.runAsync('INSERT OR REPLACE INTO content_meta (key, value) VALUES (?, ?)', [key, value]);

  const clear = (prefix = '') => db.execAsync(tables.map((table) => `DELETE FROM ${prefix}${table};`).join(''));

  // Uma chamada só: uma leitura feita durante a troca não encontra o acervo vazio.
  const swap = () =>
    db.execAsync(
      tables
        .map((table) => `DELETE FROM ${table}; INSERT OR REPLACE INTO ${table} SELECT * FROM ${STAGING}${table}; DELETE FROM ${STAGING}${table};`)
        .join(''),
    );

  async function upsert({ papers, questions, topics }: Pick<ContentPack, 'papers' | 'questions' | 'topics'>, prefix = '') {
    for (const paper of papers) {
      await db.runAsync(
        `INSERT OR REPLACE INTO ${prefix}papers (paper_id, exam, year, application, stage, mock_exam, data) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [paper.paperId, paper.exam, paper.year, paper.application, paper.stage, paper.mockExam ? 1 : 0, JSON.stringify(paper)],
      );
    }
    for (const question of questions) {
      await db.runAsync(
        `INSERT OR REPLACE INTO ${prefix}questions
         (question_id, paper_id, number, area, topic_id, requires_connection, annulled, data)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          question.questionId,
          question.paperId,
          question.number,
          question.area,
          question.topicId,
          question.requiresConnection ? 1 : 0,
          question.correctOption === null ? 1 : 0,
          JSON.stringify(question),
        ],
      );
    }
    for (const topic of topics) {
      await db.runAsync(`INSERT OR REPLACE INTO ${prefix}topics (topic_id, subject, name) VALUES (?, ?, ?)`, [
        topic.topicId,
        topic.subject,
        topic.name,
      ]);
    }
  }

  async function remove({ removedPaperIds, removedQuestionIds }: ContentChangesView, prefix: string) {
    for (const paperId of removedPaperIds) {
      await db.runAsync(`DELETE FROM ${prefix}questions WHERE paper_id = ?`, [paperId]);
      await db.runAsync(`DELETE FROM ${prefix}papers WHERE paper_id = ?`, [paperId]);
    }
    for (const questionId of removedQuestionIds) {
      await db.runAsync(`DELETE FROM ${prefix}questions WHERE question_id = ?`, [questionId]);
    }
  }

  // Ligado pela primeira página de um `reset`, até a última.
  let replacing = false;

  async function prepare() {
    await db.execAsync(LIBRARY_SCHEMA);
    const local = await readMeta('revision');
    // Só um pacote mais novo que o acervo local o substitui: as diferenças já podem ter ido além.
    if (bundled.revision() <= local) return;
    const pack = bundled.pack();
    if (pack.schemaVersion !== CONTENT_SCHEMA_VERSION || pack.revision <= local) return;
    await db.withTransactionAsync(async () => {
      await clear();
      await upsert(pack);
      await writeMeta('revision', pack.revision);
    });
  }

  /** Cria o acervo e traz o pacote do app, uma vez por execução. Uma falha é tentada de novo. */
  function ready(): Promise<void> {
    prepared ??= write(prepare).catch((error: unknown) => {
      prepared = null;
      throw error;
    });
    return prepared;
  }

  return {
    ready,

    async revision(): Promise<number> {
      await ready();
      return readMeta('revision');
    },

    /** Questões do treino, das provas mais recentes para as mais antigas, sem as anuladas. */
    async practiceQuestions({ exam, area, topicId }: PracticeFilter): Promise<QuestionRef[]> {
      await ready();
      const rows = await db.getAllAsync<{ questionId: string; requiresConnection: number }>(
        `SELECT q.question_id AS questionId, q.requires_connection AS requiresConnection
         FROM questions q JOIN papers p ON p.paper_id = q.paper_id
         WHERE p.exam = ? AND q.annulled = 0 AND (? IS NULL OR q.area = ?) AND (? IS NULL OR q.topic_id = ?)
         ORDER BY p.year DESC, p.application, p.stage, q.number, q.question_id`,
        [exam, area ?? null, area ?? null, topicId ?? null, topicId ?? null],
      );
      return rows.map((row) => ({ questionId: row.questionId, requiresConnection: row.requiresConnection === 1 }));
    },

    /** As questões pedidas que ainda valem, na ordem pedida; retiradas e anuladas ficam de fora. */
    async questionSummaries(questionIds: string[]): Promise<QuestionSummary[]> {
      await ready();
      const found = new Map<string, QuestionSummary>();
      for (let start = 0; start < questionIds.length; start += IDS_PER_QUERY) {
        const ids = questionIds.slice(start, start + IDS_PER_QUERY);
        const rows = await db.getAllAsync<{ data: string; exam: ExamId; year: number }>(
          `SELECT q.data, p.exam, p.year FROM questions q JOIN papers p ON p.paper_id = q.paper_id
           WHERE q.annulled = 0 AND q.question_id IN (${ids.map(() => '?').join(', ')})`,
          ids,
        );
        for (const row of rows) {
          const { questionId, number, area, subject, requiresConnection } = parse<PackQuestion>(row);
          found.set(questionId, {
            questionId,
            number,
            area,
            subject,
            requiresConnection,
            exam: row.exam,
            year: row.year,
          });
        }
      }
      return questionIds.flatMap((id) => found.get(id) ?? []);
    },

    /** `null`: a questão foi retirada ou anulada. */
    async practiceQuestion(questionId: string): Promise<LibraryQuestion | null> {
      await ready();
      const row = await db.getFirstAsync<{ data: string; year: number; stage: string; exam: ExamId }>(
        `SELECT q.data, p.year, p.stage, p.exam FROM questions q JOIN papers p ON p.paper_id = q.paper_id
         WHERE q.question_id = ? AND q.annulled = 0`,
        [questionId],
      );
      if (!row) return null;
      const question = parse<PackQuestion>(row);
      const { correctOption } = question;
      return correctOption === null
        ? null
        : { ...question, correctOption, year: row.year, stage: row.stage, exam: row.exam };
    },

    /** Temas com questão para treino no vestibular, em ordem de matéria e nome. */
    async topics(exam: ExamId): Promise<LibraryTopic[]> {
      await ready();
      const rows = await db.getAllAsync<LibraryTopic>(
        `SELECT t.topic_id AS topicId, t.subject, t.name, COUNT(*) AS total,
                SUM(q.requires_connection) AS requiringConnection
         FROM topics t
         JOIN questions q ON q.topic_id = t.topic_id AND q.annulled = 0
         JOIN papers p ON p.paper_id = q.paper_id
         WHERE p.exam = ?
         GROUP BY t.topic_id`,
        [exam],
      );
      return rows.sort((a, b) => a.subject.localeCompare(b.subject, 'pt-BR') || a.name.localeCompare(b.name, 'pt-BR'));
    },

    /** Provas que podem ser feitas como simulado, da mais recente para a mais antiga. */
    async examPapers(exam: ExamId): Promise<PackPaper[]> {
      await ready();
      const rows = await db.getAllAsync<{ data: string }>(
        'SELECT data FROM papers WHERE exam = ? AND mock_exam = 1 ORDER BY year DESC, application, stage',
        [exam],
      );
      return rows.map((row) => parse<PackPaper>(row));
    },

    /** A prova com as questões por número, incluindo as anuladas. `null`: não está no acervo. */
    async paper(paperId: string): Promise<LibraryPaper | null> {
      await ready();
      const paper = await db.getFirstAsync<{ data: string }>('SELECT data FROM papers WHERE paper_id = ?', [paperId]);
      if (!paper) return null;
      const questions = await db.getAllAsync<{ data: string }>(
        'SELECT data FROM questions WHERE paper_id = ? ORDER BY number, question_id',
        [paperId],
      );
      return { paper: parse<PackPaper>(paper), questions: questions.map((row) => parse<PackQuestion>(row)) };
    },

    /**
     * Aplica uma página de diferenças por inteiro, ou não aplica. A revisão só é gravada com a última
     * página: se parar no meio, a próxima tentativa refaz desde a revisão antiga. Com `reset`, as
     * páginas são montadas à parte e o acervo é trocado de uma vez, na última.
     */
    async apply(changes: ContentChangesView, first: boolean): Promise<void> {
      await ready();
      await write(() =>
        db.withTransactionAsync(async () => {
          if (first) {
            replacing = changes.reset;
            if (replacing) await clear(STAGING);
          }
          const prefix = replacing ? STAGING : '';
          await upsert(changes, prefix);
          await remove(changes, prefix);
          if (changes.nextAfter !== null) return;
          if (replacing) await swap();
          await writeMeta('revision', changes.revision);
        }),
      );
    },

    /** Quando as diferenças foram baixadas pela última vez, em milissegundos; 0 se nunca. */
    async lastSyncAt(): Promise<number> {
      await ready();
      return readMeta('lastSyncAt');
    },

    async setLastSyncAt(at: number): Promise<void> {
      await write(() => writeMeta('lastSyncAt', at));
    },
  };
}

export type ContentLibrary = ReturnType<typeof createLibrary>;
