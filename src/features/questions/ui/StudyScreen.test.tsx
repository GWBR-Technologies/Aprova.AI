import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { ContentPack } from '@contracts/content/content-pack';

import type { ContentLibrary } from '@/core/content/library';
import { contentPack, packPaper, packQuestion, testLibrary } from '@/core/content/library.testing';

import { StudyScreen } from './StudyScreen';

const mockPush = jest.fn();
const mockCopies = new Map<string, unknown>();

jest.mock('@/core/api/http', () => ({ apiGet: async () => ({ items: mockCopies.get('server') ?? [], nextAfter: null, asOf: '' }) }));
jest.mock('@/core/storage/view-copy', () => ({
  readViewCopy: async (userId: string, name: string) => mockCopies.get(`${userId}/${name}`) ?? null,
  saveViewCopy: (userId: string, name: string, view: unknown) => mockCopies.set(`${userId}/${name}`, view),
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
let mockLibrary: ContentLibrary;
jest.mock('@/core/content/instance', () => ({
  get library() {
    return mockLibrary;
  },
}));
jest.mock('@/core/study/profile', () => ({ useStudyProfile: () => ({ data: undefined }) }));
let mockOnline = true;
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));

const stock = (fields: Partial<ContentPack> = {}) => {
  mockLibrary = testLibrary(contentPack(fields));
};

const fractions = { topicId: 'topic-1', subject: 'Matemática', name: 'Frações' };
const graphs = { topicId: 'topic-2', subject: 'Matemática', name: 'Gráficos' };

let client: QueryClient;

async function renderScreen(preview = false) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <StudyScreen preview={preview} />
    </QueryClientProvider>,
  );
}

describe('StudyScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOnline = true;
    mockCopies.clear();
    stock();
  });

  afterEach(async () => {
    await screen.unmount();
    client.clear();
  });

  it('começa o treino com o vestibular e a área escolhidos', async () => {
    await renderScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Começar o treino' }));
    expect(mockPush).toHaveBeenLastCalledWith('/treino?exam=enem');

    await fireEvent.press(screen.getByRole('tab', { name: 'Fuvest' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Natureza' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Começar o treino' }));

    expect(mockPush).toHaveBeenLastCalledWith('/treino?exam=fuvest&area=natureza');
    expect(await screen.findByText('Ainda não há questões separadas por tema neste vestibular.')).toBeOnTheScreen();
  });

  it('lista os temas do acervo, sem desempenho inventado', async () => {
    stock({ topics: [fractions], questions: [packQuestion('q1', 1, { topicId: 'topic-1' })] });
    await renderScreen();

    await fireEvent.press(await screen.findByRole('button', { name: 'Frações, Matemática' }));

    expect(mockPush).toHaveBeenCalledWith('/treino?exam=enem&topicId=topic-1');
    expect(screen.queryByText(/de acerto|respondidas|exemplo/)).not.toBeOnTheScreen();
  });

  it('sem conexão, esconde o tema que só tem questão com imagem', async () => {
    mockOnline = false;
    stock({
      papers: [packPaper('paper-1')],
      topics: [fractions, graphs],
      questions: [
        packQuestion('q1', 1, { topicId: 'topic-1' }),
        packQuestion('q2', 2, { topicId: 'topic-2', requiresConnection: true }),
      ],
    });
    await renderScreen();

    expect(await screen.findByRole('button', { name: 'Frações, Matemática' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Gráficos, Matemática' })).not.toBeOnTheScreen();
    expect(screen.getByText('Alguns temas precisam de internet e estão escondidos.')).toBeOnTheScreen();
  });

  it('mostra quantas questões vencem hoje e abre a revisão', async () => {
    mockCopies.set('server', [
      {
        questionId: 'q1',
        selectedOption: 'A',
        answeredAt: '2020-01-05T12:00:00.000Z',
        review: { dueOn: '2020-01-06', streak: 0, timesWrong: 1, lastWrongAt: '2020-01-05T12:00:00.000Z' },
      },
    ]);
    stock({ questions: [packQuestion('q1', 1)] });
    await renderScreen();

    await fireEvent.press(await screen.findByRole('button', { name: 'Revisão de erros. 1 para revisar hoje' }));
    expect(mockPush).toHaveBeenLastCalledWith('/fila-revisao');
  });

  it('sem conteúdo publicado diz isso, e as telas de exemplo só aparecem na prévia', async () => {
    await renderScreen();
    expect(await screen.findByText('Ainda não há questões separadas por tema neste vestibular.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Revisão (exemplo)' })).not.toBeOnTheScreen();
    await screen.unmount();
    client.clear();

    await renderScreen(true);
    expect(screen.getByRole('button', { name: 'Revisão (exemplo)' })).toBeOnTheScreen();
  });
});
