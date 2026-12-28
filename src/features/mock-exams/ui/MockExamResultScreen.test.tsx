import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { MockExamView } from '@contracts/queries/get-mock-exam-result.query';

import { ApiRequestError } from '@/core/api/errors';
import type { OutboxRow } from '@/core/outbox/outbox';

import { MockExamResultScreen } from './MockExamResultScreen';

const mockApiGet = jest.fn<Promise<unknown>, [string]>();
const mockRow = jest.fn<Promise<Partial<OutboxRow> | null>, [string, string]>();

jest.mock('@/core/content/instance', () => ({
  library: {
    paper: async () => ({ paper: {}, questions: [{ credit: 'Crédito de teste', sourceUrl: 'https://provas.example/caderno.pdf' }] }),
  },
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), back: jest.fn(), push: mockPush, canGoBack: () => true }),
}));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
jest.mock('@/core/outbox/instance', () => ({
  getOutboxRowByResource: (userId: string, id: string) => mockRow(userId, id),
  listOutbox: async () => [],
  observeOutbox: () => () => undefined,
}));
jest.mock('@/core/storage/mock-attempt', () => ({}));
let mockOnline = true;
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));

const completed: MockExamView = {
  mockExamId: 'mock-1',
  status: 'completed',
  createdAt: '2030-11-03T18:00:00Z',
  asOf: '2030-11-03T18:01:00Z',
  result: {
    paper: {
      paperId: 'paper-1',
      exam: 'enem',
      year: 2030,
      application: 'regular',
      stage: '1º dia',
      durationMinutes: 330,
      questionCount: 90,
      version: 1,
    },
    foreignLanguage: 'es',
    correct: 58,
    total: 89,
    byArea: [{ area: 'humanas', correct: 30, total: 45 }],
    annulled: [{ questionId: 'q7', number: 7 }],
    wrong: [
      { questionId: 'q3', number: 3, selectedOption: 'A', correctOption: 'C', answerKeyVersion: 1 },
      { questionId: 'q4', number: 4, selectedOption: null, correctOption: 'B', answerKeyVersion: 1 },
    ],
    durationSeconds: 4 * 3600 + 5 * 60,
    recalculated: true,
  },
};

let client: QueryClient;

async function renderScreen() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <MockExamResultScreen mockExamId="mock-1" />
    </QueryClientProvider>,
  );
}

describe('MockExamResultScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOnline = true;
    mockApiGet.mockResolvedValue(completed);
    mockRow.mockResolvedValue(null);
  });

  afterEach(async () => {
    await screen.unmount();
    client.clear();
  });

  it('mostra os acertos do servidor, sem nota nem estimativa em pontos', async () => {
    await renderScreen();

    expect(await screen.findByText('58 de 89')).toBeOnTheScreen();
    expect(screen.getByText('questões certas · 4h05 de 5h30')).toBeOnTheScreen();
    expect(screen.getByLabelText('Humanas: 30 de 45')).toBeOnTheScreen();
    expect(screen.getByText('você marcou A · certa: C')).toBeOnTheScreen();
    expect(screen.getByText('em branco · certa: B')).toBeOnTheScreen();
    expect(screen.getByText('7. Ficaram fora do total.')).toBeOnTheScreen();
    expect(screen.getByText(/foi recalculado/)).toBeOnTheScreen();
    expect(screen.queryByText(/pontos|TRI/)).not.toBeOnTheScreen();
  });

  it('credita a prova guardada no aparelho, com a licença e o caderno oficial', async () => {
    await renderScreen();

    expect(await screen.findByText('Crédito de teste')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Licença CC BY-ND 3.0' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Abrir a prova oficial' })).toBeOnTheScreen();
  });

  it('relata uma questão do resultado com o que foi marcado nela', async () => {
    await renderScreen();

    await fireEvent.press(await screen.findByRole('button', { name: 'Relatar um problema na questão 3' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Relatar um problema na questão 4' }));

    expect(mockPush).toHaveBeenNthCalledWith(1, {
      pathname: '/relatar',
      params: { from: 'mock_result', questionId: 'q3', version: '1', selected: 'A' },
    });
    expect(mockPush).toHaveBeenNthCalledWith(2, {
      pathname: '/relatar',
      params: { from: 'mock_result', questionId: 'q4', version: '1' },
    });
  });

  it('sem conexão, não mostra o resultado do servidor', async () => {
    mockOnline = false;
    await renderScreen();

    expect(await screen.findByText('O resultado deste simulado aparece com internet.')).toBeOnTheScreen();
    expect(screen.queryByText('58 de 89')).not.toBeOnTheScreen();
  });

  it('antes do envio, avisa que o simulado está guardado no aparelho', async () => {
    mockRow.mockResolvedValue({ commandId: 'c1', state: 'queued-locally' });
    mockApiGet.mockRejectedValue(new ApiRequestError({ kind: 'http', status: 404 }));
    await renderScreen();

    expect(await screen.findByText(/guardado no aparelho/)).toBeOnTheScreen();
  });

  it('um identificador que não existe vira erro, não espera', async () => {
    mockApiGet.mockRejectedValue(new ApiRequestError({ kind: 'http', status: 404 }));
    await renderScreen();

    expect(await screen.findByText(/Não foi possível abrir este resultado/)).toBeOnTheScreen();
  });
});
