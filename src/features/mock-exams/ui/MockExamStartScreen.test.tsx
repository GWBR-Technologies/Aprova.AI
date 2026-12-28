import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import type { PackQuestion } from '@contracts/content/content-pack';
import type { Question } from '@contracts/queries/get-exam-paper-questions.query';

import type { ContentLibrary } from '@/core/content/library';
import { contentPack, packPaper, packQuestion, testLibrary } from '@/core/content/library.testing';
import type { MockAttempt, MockAttemptSheet } from '@/core/storage/mock-attempt';

import { MockExamStartScreen } from './MockExamStartScreen';

const mockReplace = jest.fn();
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
let mockLibrary: ContentLibrary;
jest.mock('@/core/content/instance', () => ({
  get library() {
    return mockLibrary;
  },
}));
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
let mockOnline = true;
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));

const paper = packPaper('paper-1', { questionCount: 2 });

const question = (questionId: string, number: number, foreignLanguage: Question['foreignLanguage'], assetId: string | null) =>
  packQuestion(questionId, number, {
    foreignLanguage,
    area: 'linguagens',
    statement: assetId ? [{ kind: 'image', assetId, description: 'Cartaz inventado' }] : [{ kind: 'text', text: 'Texto' }],
    requiresConnection: assetId !== null,
  });

function stock(images: boolean) {
  const questions: PackQuestion[] = [
    question('q1-en', 1, 'en', images ? 'img-en' : null),
    question('q1-es', 1, 'es', images ? 'img-es' : null),
    question('q2', 2, null, images ? 'img-2' : null),
  ];
  mockLibrary = testLibrary(contentPack({ papers: [{ ...paper, requiresConnection: images }], questions }));
}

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
    mockOnline = true;
    stock(true);
    mockLoadAttempt.mockResolvedValue(null);
    mockDownload.mockResolvedValue(undefined);
  });

  afterEach(() => client.clear());

  it('pergunta a língua, baixa as imagens dela e só então começa o cronômetro', async () => {
    await renderScreen();
    const start = await screen.findByRole('button', { name: 'Começar o simulado' });

    expect(start).toBeDisabled();
    expect(screen.getByText('Escolha a língua estrangeira.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Licença CC BY-ND 3.0' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Abrir a prova oficial' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('tab', { name: 'Espanhol' }));
    await fireEvent.press(start);

    expect(mockDownload).toHaveBeenCalledWith(['img-es', 'img-2'], 'exam', expect.any(Function));
    expect(mockDownload.mock.invocationCallOrder[0]).toBeLessThan(mockStart.mock.invocationCallOrder[0]);
    expect(mockStart).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ mockExamId: 'mock-exam-1', foreignLanguage: 'es' }),
    );
    // A prova guardada não leva o gabarito, que o acervo traz para o treino.
    const [, sheet] = mockStart.mock.calls[0];
    expect(sheet.questions.map((q) => q.questionId)).toEqual(['q1-es', 'q2']);
    expect(Object.keys(sheet.questions[0])).not.toEqual(expect.arrayContaining(['correctOption']));
    expect(JSON.stringify(sheet.questions)).not.toMatch(/correctOption|answerKeyVersion|explanation/);
    expect(mockReplace).toHaveBeenCalledWith('/simulado/andamento');
  });

  it('sem conexão, a prova com imagem não começa', async () => {
    mockOnline = false;
    await renderScreen();

    const start = await screen.findByRole('button', { name: 'Começar o simulado' });
    expect(start).toBeDisabled();
    expect(screen.getByText('Esta prova tem imagens e só começa com internet.')).toBeOnTheScreen();
  });

  it('sem conexão, a prova sem imagem começa', async () => {
    mockOnline = false;
    stock(false);
    await renderScreen();

    await fireEvent.press(await screen.findByRole('tab', { name: 'Inglês' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Começar o simulado' }));

    expect(mockStart).toHaveBeenCalled();
  });

  it('prova retirada do acervo diz que não está mais disponível', async () => {
    mockLibrary = testLibrary(contentPack({ papers: [] }));
    await renderScreen();

    expect(await screen.findByText('Esta prova não está mais disponível.')).toBeOnTheScreen();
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
      paper: { ...paper, year: 2029 },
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
