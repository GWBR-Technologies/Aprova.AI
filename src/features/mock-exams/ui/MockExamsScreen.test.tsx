import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { PackPaper } from '@contracts/content/content-pack';
import type { MockExamHistoryView } from '@contracts/queries/get-mock-exam-history.query';

import type { ContentLibrary } from '@/core/content/library';
import { contentPack, testLibrary } from '@/core/content/library.testing';
import type { MockAttempt } from '@/core/storage/mock-attempt';

import { MockExamsScreen } from './MockExamsScreen';

const mockPush = jest.fn();
const mockApiGet = jest.fn<Promise<unknown>, [string]>();
const mockLoadAttempt = jest.fn<Promise<MockAttempt | null>, [string]>();

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
    useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  };
});
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
const mockListOutbox = jest.fn<Promise<unknown[]>, []>();
jest.mock('@/core/outbox/instance', () => ({ listOutbox: () => mockListOutbox() }));
let mockLibrary: ContentLibrary;
jest.mock('@/core/content/instance', () => ({
  get library() {
    return mockLibrary;
  },
}));
jest.mock('@/core/study/profile', () => ({ useStudyProfile: () => ({ data: { targetExam: 'fuvest' } }) }));
jest.mock('@/core/storage/mock-attempt', () => ({ loadAttempt: (userId: string) => mockLoadAttempt(userId) }));
let mockOnline = true;
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));

const paper = {
  paperId: 'paper-1',
  exam: 'fuvest' as const,
  year: 2030,
  application: 'regular',
  stage: '1ª fase',
  durationMinutes: 300,
  questionCount: 80,
  version: 1,
};
const packed: PackPaper = { ...paper, mockExam: true, requiresConnection: false };

function answer(papers: PackPaper[], history: MockExamHistoryView['items'] = []) {
  mockLibrary = testLibrary(contentPack({ papers }));
  mockApiGet.mockResolvedValue({ items: history, nextBefore: null, asOf: '2030-11-01T12:00:00Z' });
}

let client: QueryClient;

async function renderScreen() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <MockExamsScreen />
    </QueryClientProvider>,
  );
}

describe('MockExamsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOnline = true;
    mockListOutbox.mockResolvedValue([]);
    mockLoadAttempt.mockResolvedValue(null);
    answer([]);
  });

  afterEach(() => client.clear());

  it('sem conexão, mostra só os simulados que ainda estão na fila', async () => {
    mockOnline = false;
    const row = (resourceId: string, state: string) => ({ route: 'complete-mock-exam', resourceId, state, createdAt: Date.UTC(2030, 10, 1) });
    mockListOutbox.mockResolvedValue([row('mock-1', 'queued-locally'), row('mock-2', 'received')]);
    await renderScreen();

    expect(await screen.findByRole('button', { name: /Aguardando envio/ })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Corrigindo/ })).not.toBeOnTheScreen();
    expect(screen.getByText('Os resultados já corrigidos aparecem com internet.')).toBeOnTheScreen();
    expect(screen.queryByText('Os simulados que você concluir aparecem aqui.')).not.toBeOnTheScreen();
  });

  it('sem prova publicada diz isso, sem provas nem resultados de exemplo', async () => {
    await renderScreen();

    expect(await screen.findByText('Ainda não há provas publicadas neste vestibular.')).toBeOnTheScreen();
    expect(await screen.findByText('Os simulados que você concluir aparecem aqui.')).toBeOnTheScreen();
    expect(screen.queryByText('EM ANDAMENTO')).not.toBeOnTheScreen();
  });

  it('sem conexão, mostra só a prova sem imagem e avisa que há outras', async () => {
    mockOnline = false;
    answer([packed, { ...packed, paperId: 'paper-2', year: 2029, requiresConnection: true }]);
    await renderScreen();

    expect(await screen.findByRole('button', { name: 'Fazer o simulado Fuvest 2030 · 1ª fase' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Fuvest 2029/ })).not.toBeOnTheScreen();
    expect(screen.getByText('Algumas provas precisam de internet e estão escondidas.')).toBeOnTheScreen();
  });

  it('sem conexão e com imagem em todas, diz que só começam com internet', async () => {
    mockOnline = false;
    answer([{ ...packed, requiresConnection: true }]);
    await renderScreen();

    expect(await screen.findByText('As provas deste vestibular têm imagens e só começam com internet.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Fazer o simulado/ })).not.toBeOnTheScreen();
  });

  it('lista as provas do vestibular do perfil e abre a escolhida', async () => {
    answer([packed]);
    await renderScreen();

    await fireEvent.press(await screen.findByRole('button', { name: 'Fazer o simulado Fuvest 2030 · 1ª fase' }));

    expect(screen.getByText('80 questões · 5h')).toBeOnTheScreen();
    expect(mockPush).toHaveBeenCalledWith('/simulado/paper-1');
  });

  it('mostra o simulado em andamento e o resultado em acertos', async () => {
    mockLoadAttempt.mockResolvedValue({
      mockExamId: 'mock-9',
      paper,
      questions: [],
      foreignLanguage: null,
      startedAt: '2030-11-01T12:00:00Z',
      answers: { q1: 'A' },
      index: 0,
    });
    answer(
      [],
      [
        {
          mockExamId: 'mock-1',
          status: 'completed',
          createdAt: '2030-11-01T12:00:00Z',
          result: {
            paper,
            foreignLanguage: null,
            correct: 51,
            total: 80,
            byArea: [],
            annulled: [],
            wrong: [],
            durationSeconds: 100,
            recalculated: false,
          },
        },
      ],
    );
    await renderScreen();

    await fireEvent.press(await screen.findByRole('button', { name: /51 de 80 acertos/ }));
    expect(mockPush).toHaveBeenCalledWith('/simulado/resultado/mock-1');

    await fireEvent.press(await screen.findByRole('button', { name: 'Continuar o simulado' }));
    expect(mockPush).toHaveBeenCalledWith('/simulado/andamento');
  });
});
