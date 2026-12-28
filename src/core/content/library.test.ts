import type { ContentChangesView } from '@contracts/queries/get-content-changes.query';

import { createLibrary } from './library';
import { contentPack, memoryDb, packPaper, packQuestion, testLibrary } from './library.testing';

const changes = (fields: Partial<ContentChangesView> = {}): ContentChangesView => ({
  schemaVersion: 1,
  reset: false,
  revision: 2,
  papers: [],
  questions: [],
  topics: [],
  removedPaperIds: [],
  removedQuestionIds: [],
  nextAfter: null,
  asOf: '2030-11-02T12:00:00Z',
  ...fields,
});

const pack = contentPack({
  papers: [
    packPaper('paper-1'),
    packPaper('paper-0', { year: 2029, requiresConnection: true }),
    packPaper('lista', { exam: 'fuvest', mockExam: false }),
  ],
  questions: [
    packQuestion('velha', 1, { paperId: 'paper-0', topicId: 't1', requiresConnection: true }),
    packQuestion('segunda', 2, { area: 'natureza' }),
    packQuestion('primeira', 1, { topicId: 't1' }),
    packQuestion('anulada', 3, { correctOption: null, topicId: 't2' }),
    packQuestion('outra', 1, { paperId: 'lista', topicId: 't2' }),
  ],
  topics: [
    { topicId: 't2', subject: 'Química', name: 'Ácidos' },
    { topicId: 't1', subject: 'Matemática', name: 'Álgebra' },
    { topicId: 'vazio', subject: 'Biologia', name: 'Células' },
  ],
});

const ids = async (library: ReturnType<typeof testLibrary>) =>
  (await library.practiceQuestions({ exam: 'enem' })).map((ref) => ref.questionId);

describe('pacote do app', () => {
  it('é lido em listas filtradas, das provas novas para as antigas e sem as anuladas', async () => {
    const library = testLibrary(pack);

    await expect(library.practiceQuestions({ exam: 'enem' })).resolves.toEqual([
      { questionId: 'primeira', requiresConnection: false },
      { questionId: 'segunda', requiresConnection: false },
      { questionId: 'velha', requiresConnection: true },
    ]);
    await expect(library.practiceQuestions({ exam: 'enem', area: 'natureza' })).resolves.toHaveLength(1);
    await expect(library.practiceQuestions({ exam: 'enem', topicId: 't1' })).resolves.toHaveLength(2);
    await expect(library.practiceQuestion('primeira')).resolves.toMatchObject({ correctOption: 'B', year: 2030, stage: '1º dia' });
    await expect(library.practiceQuestion('anulada')).resolves.toBeNull();
  });

  it('lista os temas com questão no vestibular, contando as que precisam de internet', async () => {
    await expect(testLibrary(pack).topics('enem')).resolves.toEqual([
      { topicId: 't1', subject: 'Matemática', name: 'Álgebra', total: 2, requiringConnection: 1 },
    ]);
  });

  it('lista só as provas completas, e a prova traz também as anuladas', async () => {
    const library = testLibrary(pack);

    await expect(library.examPapers('enem')).resolves.toMatchObject([{ paperId: 'paper-1' }, { paperId: 'paper-0' }]);
    await expect(library.examPapers('fuvest')).resolves.toEqual([]);
    const paper = await library.paper('paper-1');
    expect(paper?.questions.map((question) => question.questionId)).toEqual(['primeira', 'segunda', 'anulada']);
    await expect(library.paper('nenhuma')).resolves.toBeNull();
  });

  it('só substitui o acervo local se a revisão for maior, e só então lê o arquivo grande', async () => {
    const db = memoryDb();
    await testLibrary(pack, db).ready();
    const readPack = jest.fn(() => contentPack({ questions: [] }));

    await createLibrary(db, { revision: () => 1, pack: readPack }).ready();
    expect(readPack).not.toHaveBeenCalled();

    const newer = createLibrary(db, { revision: () => 5, pack: () => contentPack({ revision: 5, questions: [packQuestion('nova', 1)] }) });
    await expect(ids(newer)).resolves.toEqual(['nova']);
    await expect(newer.revision()).resolves.toBe(5);
  });

  it('um pacote vazio deixa o app sem conteúdo, sem erro', async () => {
    const library = testLibrary(contentPack({ revision: 0, papers: [] }));

    await expect(library.examPapers('enem')).resolves.toEqual([]);
    await expect(library.topics('enem')).resolves.toEqual([]);
    await expect(library.revision()).resolves.toBe(0);
  });

  it('ignora um formato que o app não conhece', async () => {
    const unknown = { ...contentPack({ questions: [packQuestion('q', 1)] }), schemaVersion: 2 as 1 };

    await expect(ids(testLibrary(unknown))).resolves.toEqual([]);
  });

  it('tenta de novo depois de uma falha na primeira leitura', async () => {
    const readPack = jest.fn(() => pack);
    readPack.mockImplementationOnce(() => {
      throw new Error('arquivo');
    });
    const library = createLibrary(memoryDb(), { revision: () => 1, pack: readPack });

    await expect(library.ready()).rejects.toThrow('arquivo');
    await expect(ids(library)).resolves.toHaveLength(3);
  });
});

describe('resumos para a revisão', () => {
  it('devolve na ordem pedida, sem as anuladas nem as que não existem', async () => {
    const summaries = await testLibrary(pack).questionSummaries(['velha', 'anulada', 'sumida', 'primeira']);

    expect(summaries.map((item) => [item.questionId, item.exam, item.year, item.requiresConnection])).toEqual([
      ['velha', 'enem', 2029, true],
      ['primeira', 'enem', 2030, false],
    ]);
  });
});

describe('diferenças', () => {
  it('acrescenta, corrige e retira, inclusive as questões de uma prova retirada', async () => {
    const library = testLibrary(pack);

    await library.apply(
      changes({
        questions: [packQuestion('primeira', 1, { correctOption: 'A', answerKeyVersion: 4 }), packQuestion('nova', 4)],
        removedQuestionIds: ['segunda'],
        removedPaperIds: ['paper-0'],
      }),
      true,
    );

    await expect(ids(library)).resolves.toEqual(['primeira', 'nova']);
    await expect(library.practiceQuestion('primeira')).resolves.toMatchObject({ correctOption: 'A', answerKeyVersion: 4 });
    await expect(library.revision()).resolves.toBe(2);
  });

  it('só grava a revisão com a última página', async () => {
    const library = testLibrary(pack);

    await library.apply(changes({ revision: 7, nextAfter: 'p2' }), true);
    await expect(library.revision()).resolves.toBe(1);

    await library.apply(changes({ revision: 7 }), false);
    await expect(library.revision()).resolves.toBe(7);
  });

  it('com reset, mantém o acervo atual até a última página e troca tudo de uma vez', async () => {
    const library = testLibrary(pack);
    const before = await ids(library);
    const first = changes({ reset: true, papers: [packPaper('p9')], questions: [packQuestion('a', 1, { paperId: 'p9' })], nextAfter: 'x' });

    await library.apply(first, true);
    await expect(ids(library)).resolves.toEqual(before);
    await expect(library.revision()).resolves.toBe(1);
    await library.apply(changes({ questions: [packQuestion('b', 2, { paperId: 'p9' })] }), false);

    await expect(ids(library)).resolves.toEqual(['a', 'b']);
    await expect(library.revision()).resolves.toBe(2);
  });

  it('um reset interrompido não deixa restos na tentativa seguinte', async () => {
    const library = testLibrary(pack);

    await library.apply(changes({ reset: true, papers: [packPaper('p9')], questions: [packQuestion('resto', 9, { paperId: 'p9' })], nextAfter: 'x' }), true);
    await library.apply(changes({ reset: true, papers: [packPaper('p9')], questions: [packQuestion('a', 1, { paperId: 'p9' })] }), true);

    await expect(ids(library)).resolves.toEqual(['a']);
  });

  it('uma página que falha não muda nada', async () => {
    const library = testLibrary(pack);
    const broken = packQuestion('x', 9);
    Object.defineProperty(broken, 'paperId', { value: null });

    await expect(library.apply(changes({ removedQuestionIds: ['primeira'], questions: [broken] }), true)).rejects.toThrow();
    await expect(ids(library)).resolves.toContain('primeira');
    await expect(library.revision()).resolves.toBe(1);
  });
});
