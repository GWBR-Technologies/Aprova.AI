import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import type { ExamPaperQuestionsView, Question } from '@contracts/queries/get-exam-paper-questions.query';

import type { MockAttempt, MockAttemptSheet } from '@/core/storage/mock-attempt';

import { MockExamStartScreen } from './MockExamStartScreen';

const mockReplace = jest.fn();
const mockApiGet = jest.fn<Promise<unknown>, [string]>();
const mockDownload = jest.fn<Promise<void>, [string[], string, (done: number, total: number) => void]>();
const mockClearAssets = jest.fn();
const mockStart = jest.fn<void, [string, MockAttemptSheet]>();
const mockLoadAttempt = jest.fn<Promise<MockAttempt | null>, [string]>();
const mockClearAttempt = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, back: jest.fn(), push: jest.fn(), canGoBack: () => true }),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'mock-exam-1' }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
jest.mock('@/core/outbox/instance', () => ({}));
jest.mock('@/core/content/assets', () => ({
  downloadAssets: (ids: string[], keep: string, onProgress: (done: number, total: number) => void) =>
    mockDownload(ids, keep, onProgress),
  clearExamAssets: () => mockClearAssets(),
}));
jest.mock('@/core/storage/mock-attempt', () => ({
  startAttempt: (userId: string, sheet: MockAttemptSheet) => mockStart(userId, sheet),
  loadAttempt: (userId: string) => mockLoadAttempt(userId),
  clearAttempt: (userId: string) => mockClearAttempt(userId),
}));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));

const question = (questionId: string, number: number, foreignLanguage: Question['foreignLanguage'], assetId: string): Question => ({
  questionId,
  paperId: 'paper-1',
  number,
  foreignLanguage,
  area: 'linguagens',
  subject: null,
  topicId: null,
  statement: [{ kind: 'image', assetId, description: 'Cartaz inventado' }],
  options: [{ id: 'A', content: [{ kind: 'text', text: 'Azul' }] }],
  sourceUrl: 'https://example.com/prova',
  credit: 'Questão inventada',
});

const view: ExamPaperQuestionsView = {
  paper: {
    paperId: 'paper-1',
    exam: 'enem',
    year: 2030,
    application: 'regular',
    stage: '1º dia',
    durationMinutes: 330,
    questionCount: 2,
    version: 1,
  },
  questions: [question('q1-en', 1, 'en', 'img-en'), question('q1-es', 1, 'es', 'img-es'), question('q2', 2, null, 'img-2')],
  asOf: '2030-11-01T12:00:00Z',
};

let client: QueryClient;

async function renderScreen() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <MockExamStartScreen paperId="paper-1" />
    </QueryClientProvider>,
  );
}

describe('MockExamStartScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockApiGet.mockResolvedValue(view);
    mockLoadAttempt.mockResolvedValue(null);
    mockDownload.mockResolvedValue(undefined);
  });

  afterEach(() => client.clear());

  it('pergunta a língua, baixa as imagens dela e só então começa o cronômetro', async () => {
    await renderScreen();
    const start = await screen.findByRole('button', { name: 'Começar o simulado' });

    expect(start).toBeDisabled();
    expect(screen.getByText('Escolha a língua estrangeira.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('tab', { name: 'Espanhol' }));
    await fireEvent.press(start);

    expect(mockDownload).toHaveBeenCalledWith(['img-es', 'img-2'], 'exam', expect.any(Function));
    expect(mockDownload.mock.invocationCallOrder[0]).toBeLessThan(mockStart.mock.invocationCallOrder[0]);
    expect(mockStart).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ mockExamId: 'mock-exam-1', foreignLanguage: 'es', questions: [view.questions[1], view.questions[2]] }),
    );
    expect(mockReplace).toHaveBeenCalledWith('/simulado/andamento');
  });

  it('se uma imagem não baixa, não começa', async () => {
    mockDownload.mockRejectedValue(new Error('sem rede'));
    await renderScreen();

    await fireEvent.press(await screen.findByRole('tab', { name: 'Inglês' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Começar o simulado' }));

    expect(await screen.findByText(/O cronômetro não começou/)).toBeOnTheScreen();
    expect(mockStart).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('com outro simulado em andamento, só apaga depois de confirmar', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockLoadAttempt.mockResolvedValue({
      mockExamId: 'mock-0',
      paper: { ...view.paper, year: 2029 },
      questions: [],
      foreignLanguage: null,
      startedAt: '2030-11-01T12:00:00Z',
      answers: {},
      index: 0,
    });
    await renderScreen();

    await fireEvent.press(await screen.findByRole('button', { name: 'Descartar e escolher outro' }));

    expect(screen.queryByRole('button', { name: 'Começar o simulado' })).not.toBeOnTheScreen();
    expect(mockClearAttempt).not.toHaveBeenCalled();
    await act(async () => alert.mock.calls[0][2]?.[1].onPress?.());
    expect(mockClearAttempt).toHaveBeenCalledWith('user-1');
    expect(mockClearAssets).toHaveBeenCalled();
    alert.mockRestore();
  });
});
