// Só para os testes: o acervo real sobre um SQLite em memória, com conteúdo inventado.
import { DatabaseSync } from 'node:sqlite';

import type { ContentPack, PackPaper, PackQuestion } from '@contracts/content/content-pack';

import { createLibrary, type LibraryDb } from './library';

export function memoryDb(): LibraryDb & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  return {
    raw,
    execAsync: async (sql) => {
      raw.exec(sql);
    },
    runAsync: async (sql, params) => raw.prepare(sql).run(...params),
    getAllAsync: async <T,>(sql: string, params: (string | number | null)[]) => raw.prepare(sql).all(...params) as T[],
    getFirstAsync: async <T,>(sql: string, params: (string | number | null)[]) =>
      (raw.prepare(sql).get(...params) ?? null) as T | null,
    withTransactionAsync: async (task) => {
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

export function packPaper(paperId: string, fields: Partial<PackPaper> = {}): PackPaper {
  return {
    paperId,
    exam: 'enem',
    year: 2030,
    application: 'regular',
    stage: '1º dia',
    durationMinutes: 330,
    questionCount: 2,
    version: 1,
    mockExam: true,
    requiresConnection: false,
    ...fields,
  };
}

export function packQuestion(questionId: string, number: number, fields: Partial<PackQuestion> = {}): PackQuestion {
  return {
    questionId,
    paperId: 'paper-1',
    number,
    foreignLanguage: null,
    area: 'matematica',
    subject: null,
    topicId: null,
    statement: [{ kind: 'text', text: `Conta inventada ${number}` }],
    options: [
      { id: 'A', content: [{ kind: 'text', text: 'Sete' }] },
      { id: 'B', content: [{ kind: 'text', text: 'Nove' }] },
    ],
    sourceUrl: 'https://example.com/prova',
    credit: 'Questão inventada para teste',
    correctOption: 'B',
    answerKeyVersion: 3,
    explanation: null,
    requiresConnection: false,
    ...fields,
  };
}

export function contentPack(fields: Partial<ContentPack> = {}): ContentPack {
  return {
    schemaVersion: 1,
    revision: 1,
    generatedAt: '2030-11-01T12:00:00Z',
    papers: [packPaper('paper-1')],
    questions: [],
    topics: [],
    ...fields,
  };
}

export function testLibrary(pack: ContentPack = contentPack(), db: LibraryDb = memoryDb()) {
  return createLibrary(db, { revision: () => pack.revision, pack: () => pack });
}
