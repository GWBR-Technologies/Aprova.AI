import { describe, expect, it } from 'vitest';

import { makeBuildContentPackHandler } from '../../src/application/content/build-content-pack.handler.ts';
import type { ContentChanges, ContentChangesStore } from '../../src/application/ports/content-changes.port.ts';
import { makeGetContentChangesHandler } from '../../src/application/queries/get-content-changes.handler.ts';
import { examplePaper, exampleQuestion } from '../support/content-memory-store.ts';

const asOf = new Date('2026-10-31T12:00:00Z');
const paper = { ...examplePaper({ complete: false }), asOf, requiresConnection: true };
const topic = { topicId: 'tema-1', subject: 'EXEMPLO', topicName: 'Tema' };
const question = (number: number, over: Parameters<typeof exampleQuestion>[2] = {}) => ({
  ...exampleQuestion(paper.id, number, over),
  ...{ exam: 'enem' as const, year: 2020, stage: 'EXEMPLO', sortKey: String(number), requiresConnection: number === 1, asOf },
});

/** Acervo na revisão 5; cada pedido a `changes` fica em `asked` e recebe a próxima página. */
function store(...pages: Partial<ContentChanges>[]) {
  const asked: Parameters<ContentChangesStore['changes']>[0][] = [];
  const reads: ContentChangesStore = {
    current: async () => ({ revision: 5, asOf }),
    changes: async (page) => {
      asked.push(page);
      return { papers: [], questions: [], removedPaperIds: [], removedQuestionIds: [], nextAfter: null, ...pages[asked.length - 1] };
    },
  };
  return { asked, reads };
}

describe('diferenças do acervo', () => {
  it('leva gabarito e marca de conexão, e só os campos do contrato', async () => {
    const [marked, annulled] = [question(1, topic), question(2, { ...topic, correctOption: null })];
    const { reads } = store({ papers: [paper], questions: [marked, annulled], removedPaperIds: ['p'], removedQuestionIds: ['q'], nextAfter: 'cursor' });
    const view = await makeGetContentChangesHandler({ reads })({ since: 3 });

    expect(view).toMatchObject({ schemaVersion: 1, reset: false, revision: 5, removedPaperIds: ['p'], removedQuestionIds: ['q'], nextAfter: 'cursor', asOf: asOf.toISOString() });
    expect(view.papers).toEqual([
      {
        ...{ paperId: paper.id, exam: 'enem', year: 2020, application: 'regular', stage: 'EXEMPLO', durationMinutes: 60, questionCount: 1, version: 1 },
        ...{ mockExam: false, requiresConnection: true },
      },
    ]);
    expect(view.questions[0]).toEqual({
      ...{ questionId: marked.id, paperId: paper.id, number: 1, foreignLanguage: null, area: 'humanas', subject: 'EXEMPLO', topicId: 'tema-1' },
      ...{ statement: marked.statement, options: marked.options, sourceUrl: marked.sourceUrl, credit: marked.credit },
      ...{ correctOption: 'B', answerKeyVersion: 1, explanation: null, requiresConnection: true },
    });
    expect(view.questions[1]).toMatchObject({ correctOption: null, requiresConnection: false });
    expect(view.topics).toEqual([{ topicId: 'tema-1', subject: 'EXEMPLO', name: 'Tema' }]);
  });

  it('quem está em dia recebe uma resposta vazia, sem consultar os itens', async () => {
    const { reads, asked } = store();
    expect(await makeGetContentChangesHandler({ reads })({ since: 5 })).toMatchObject({ reset: false, revision: 5, papers: [], questions: [], nextAfter: null });
    expect(asked).toEqual([]);
  });

  it('uma revisão que o servidor não teve recomeça do zero, com o aviso só na primeira página', async () => {
    const { reads, asked } = store({ nextAfter: 'cursor' });
    const get = makeGetContentChangesHandler({ reads });
    expect((await get({ since: 9 })).reset).toBe(true);
    expect((await get({ since: 9, after: 'cursor' })).reset).toBe(false);
    expect(asked).toEqual([{ since: 0, after: null, limit: 100 }, { since: 0, after: 'cursor', limit: 100 }]);
  });
});

describe('pacote do app', () => {
  it('junta todas as páginas, sem repetir temas', async () => {
    const { reads, asked } = store({ papers: [paper], questions: [question(1, topic)], nextAfter: 'cursor' }, { questions: [question(2, topic), question(3)] });
    const pack = await makeBuildContentPackHandler({ reads, now: () => asOf })();
    expect(pack).toMatchObject({ schemaVersion: 1, revision: 5, generatedAt: asOf.toISOString(), papers: [{ paperId: paper.id }] });
    expect(pack.questions.map((q) => q.number)).toEqual([1, 2, 3]);
    expect(pack.topics).toHaveLength(1);
    expect(asked.map((p) => [p.since, p.after])).toEqual([[0, null], [0, 'cursor']]);
  });
});
