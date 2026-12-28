import type { QuestionProgress, QuestionProgressView } from '@contracts/queries/get-question-progress.query';

import { mergeProgress, readProgress, recordLocalAnswer, refreshProgress, reviewQueue } from './progress';

const mockGet = jest.fn<Promise<QuestionProgressView>, [string]>();
const mockCopies = new Map<string, unknown>();

jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockGet(path) }));
jest.mock('@/core/storage/view-copy', () => ({
  readViewCopy: async (userId: string, name: string) => mockCopies.get(`${userId}/${name}`) ?? null,
  saveViewCopy: (userId: string, name: string, view: unknown) => mockCopies.set(`${userId}/${name}`, view),
}));

const answered = (
  questionId: string,
  answeredAt: string,
  review: QuestionProgress['review'] = null,
): QuestionProgress => ({ questionId, selectedOption: 'A', answeredAt, review });

const review = (dueOn: string | null): QuestionProgress['review'] => ({
  dueOn,
  streak: 0,
  timesWrong: 1,
  lastWrongAt: '2030-11-01T12:00:00.000Z',
});

const page = (items: QuestionProgress[], nextAfter: string | null = null): QuestionProgressView => ({
  items,
  nextAfter,
  asOf: '',
});

// 1h da manhã em UTC ainda é o dia anterior em São Paulo.
const NOW = Date.parse('2030-11-03T01:00:00.000Z');

describe('mergeProgress', () => {
  it('vale a resposta mais nova, e a do aparelho fica marcada como ainda não vista pelo servidor', () => {
    const merged = mergeProgress(
      [answered('a', '2030-11-01T10:00:00.000Z', review('2030-11-02')), answered('b', '2030-11-02T10:00:00.000Z')],
      {
        a: { selectedOption: 'B', answeredAt: '2030-11-02T10:00:00.000Z' },
        b: { selectedOption: 'C', answeredAt: '2030-11-01T10:00:00.000Z' },
        c: { selectedOption: 'D', answeredAt: '2030-11-02T10:00:00.000Z' },
      },
    );

    expect(merged.map((entry) => [entry.questionId, entry.selectedOption, entry.unsynced])).toEqual([
      ['a', 'B', true],
      ['b', 'A', false],
      ['c', 'D', true],
    ]);
  });
});

describe('reviewQueue', () => {
  it('separa o que vence até hoje, o que fica para depois e o que saiu da fila', () => {
    const queue = reviewQueue(
      mergeProgress(
        [
          answered('hoje', '2030-11-01T10:00:00.000Z', review('2030-11-02')),
          answered('atrasada', '2030-11-01T10:00:00.000Z', review('2030-10-20')),
          answered('amanha', '2030-11-01T10:00:00.000Z', review('2030-11-03')),
          answered('dominada', '2030-11-01T10:00:00.000Z', review(null)),
          answered('acertada', '2030-11-01T10:00:00.000Z'),
          answered('respondida-agora', '2030-11-01T10:00:00.000Z', review('2030-11-02')),
        ],
        { 'respondida-agora': { selectedOption: 'B', answeredAt: '2030-11-02T23:00:00.000Z' } },
      ),
      NOW,
    );

    expect(queue.due.map((entry) => entry.questionId)).toEqual(['atrasada', 'hoje']);
    expect(queue).toMatchObject({ later: 1, mastered: 1 });
  });
});

describe('progresso no aparelho', () => {
  beforeEach(() => {
    mockCopies.clear();
    mockGet.mockReset();
  });

  it('guarda duas respostas seguidas sem perder nenhuma', async () => {
    await Promise.all([
      recordLocalAnswer('u1', 'a', { selectedOption: 'A', answeredAt: '2030-11-01T10:00:00.000Z' }),
      recordLocalAnswer('u1', 'b', { selectedOption: 'B', answeredAt: '2030-11-01T10:00:01.000Z' }),
    ]);

    await expect(readProgress('u1')).resolves.toHaveLength(2);
  });

  it('baixa todas as páginas e esquece a resposta local que o servidor já cobre', async () => {
    await recordLocalAnswer('u1', 'a', { selectedOption: 'A', answeredAt: '2030-11-01T10:00:00.000Z' });
    await recordLocalAnswer('u1', 'b', { selectedOption: 'B', answeredAt: '2030-11-02T10:00:00.000Z' });
    mockGet
      .mockResolvedValueOnce(page([answered('a', '2030-11-01T10:00:00.000Z')], 'p2'))
      .mockResolvedValueOnce(page([answered('b', '2030-11-01T10:00:00.000Z')]));

    await refreshProgress('u1');

    expect(mockGet.mock.calls.map(([path]) => path)).toEqual([
      '/v1/me/question-progress?limit=500',
      '/v1/me/question-progress?limit=500&after=p2',
    ]);
    const progress = await readProgress('u1');
    expect(progress.map((entry) => [entry.questionId, entry.unsynced])).toEqual([
      ['a', false],
      ['b', true],
    ]);
  });

  it('uma página que falha mantém a cópia anterior', async () => {
    mockGet.mockResolvedValueOnce(page([answered('a', '2030-11-01T10:00:00.000Z')]));
    await refreshProgress('u1');
    mockGet.mockResolvedValueOnce(page([], 'p2')).mockRejectedValueOnce(new Error('sem rede'));

    await expect(refreshProgress('u1')).rejects.toThrow('sem rede');
    await expect(readProgress('u1')).resolves.toHaveLength(1);
  });
});
