import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { QuestionProgress, QuestionProgressView } from '@contracts/queries/get-question-progress.query';

import type { ContentLibrary } from '@/core/content/library';
import { contentPack, packQuestion, testLibrary } from '@/core/content/library.testing';

import { ReviewQueueScreen } from './ReviewQueueScreen';

const mockGet = jest.fn<Promise<QuestionProgressView>, [string]>();
const mockCopies = new Map<string, unknown>();

jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockGet(path) }));
jest.mock('@/core/storage/view-copy', () => ({
  readViewCopy: async (userId: string, name: string) => mockCopies.get(`${userId}/${name}`) ?? null,
  saveViewCopy: (userId: string, name: string, view: unknown) => mockCopies.set(`${userId}/${name}`, view),
}));
let mockLibrary: ContentLibrary;
jest.mock('@/core/content/instance', () => ({
  get library() {
    return mockLibrary;
  },
}));
let mockOnline = true;
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));

const missed = (questionId: string, fields: Partial<NonNullable<QuestionProgress['review']>> = {}): QuestionProgress => ({
  questionId,
  selectedOption: 'A',
  answeredAt: '2020-01-05T12:00:00.000Z',
  review: { dueOn: '2020-01-06', streak: 0, timesWrong: 1, lastWrongAt: '2020-01-05T12:00:00.000Z', ...fields },
});

const onReview = jest.fn();
let client: QueryClient;

async function renderScreen(items: QuestionProgress[]) {
  mockGet.mockResolvedValue({ items, nextAfter: null, asOf: '' });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <ReviewQueueScreen onClose={jest.fn()} onReview={onReview} />
    </QueryClientProvider>,
  );
}

describe('ReviewQueueScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCopies.clear();
    mockOnline = true;
    mockLibrary = testLibrary(
      contentPack({
        questions: [
          packQuestion('q1', 1, { subject: 'Frações' }),
          packQuestion('q2', 2, { area: 'natureza' }),
          packQuestion('q3', 3, { requiresConnection: true }),
        ],
      }),
    );
  });

  afterEach(async () => {
    await screen.unmount();
    client.clear();
  });

  it('lista as vencidas, conta as outras e começa pela escolhida', async () => {
    await renderScreen([
      missed('q1', { timesWrong: 2 }),
      missed('q2'),
      missed('sumida'),
      missed('depois', { dueOn: '2999-01-01' }),
      missed('dominada', { dueOn: null }),
    ]);

    expect(await screen.findByText('Frações · Questão 1')).toBeOnTheScreen();
    expect(screen.getByText('Natureza · Questão 2')).toBeOnTheScreen();
    expect(screen.getAllByText('Enem 2030 · errada em 05/01')).toHaveLength(2);
    expect(screen.getByText('ERROU DE NOVO')).toBeOnTheScreen();
    expect(screen.getByText('1 questão volta nos próximos dias.')).toBeOnTheScreen();
    expect(screen.getByText('1 questão saiu da fila com três acertos seguidos.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: /^Natureza · Questão 2/ }));
    expect(onReview).toHaveBeenLastCalledWith({ startId: 'q2', area: undefined });

    await fireEvent.press(screen.getByRole('tab', { name: 'Natureza' }));
    expect(screen.queryByText('Frações · Questão 1')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Revisar agora' }));
    expect(onReview).toHaveBeenLastCalledWith({ area: 'natureza' });
  });

  it('sem conexão, monta a fila pela cópia e esconde a questão com imagem', async () => {
    mockOnline = false;
    mockCopies.set('user-1/question-progress', [missed('q1'), missed('q3')]);
    mockGet.mockRejectedValue(new Error('sem rede'));
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    await render(
      <QueryClientProvider client={client}>
        <ReviewQueueScreen onClose={jest.fn()} onReview={onReview} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Frações · Questão 1')).toBeOnTheScreen();
    expect(screen.queryByText(/Questão 3/)).not.toBeOnTheScreen();
    expect(screen.getByText('Algumas questões precisam de internet e estão escondidas.')).toBeOnTheScreen();
  });

  it('sem erro vencido, diz que não há nada e não oferece a revisão', async () => {
    await renderScreen([]);

    expect(await screen.findByText('Nada para revisar hoje')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Revisar agora' })).not.toBeOnTheScreen();
  });
});
