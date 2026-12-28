import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { PerformanceSummaryView } from '@contracts/queries/get-performance-summary.query';

import { PerformanceScreen } from './PerformanceScreen';

const mockGet = jest.fn<Promise<PerformanceSummaryView>, [string]>();

jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockGet(path) }));
let mockOnline = true;
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));

const summary = (fields: Partial<PerformanceSummaryView> = {}): PerformanceSummaryView => ({
  questions: { total: { answered: 0, correct: 0 }, byArea: [], bySubject: [], strongestSubject: null, weakestSubject: null },
  mockExams: { completed: 0, recent: [] },
  essays: { corrected: 0, byRubric: [] },
  focus: { days: [], last30DaysSeconds: 0 },
  reviewDueCount: 0,
  asOf: '',
  ...fields,
});

const fractions = { area: 'matematica' as const, subject: 'Frações', answered: 12, correct: 9 };
const ecology = { area: 'natureza' as const, subject: 'Ecologia', answered: 10, correct: 3 };

const onReview = jest.fn();
let client: QueryClient;

async function renderScreen(view: PerformanceSummaryView = summary()) {
  mockGet.mockResolvedValue(view);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <PerformanceScreen onClose={jest.fn()} onReview={onReview} />
    </QueryClientProvider>,
  );
}

describe('PerformanceScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOnline = true;
  });

  afterEach(async () => {
    await screen.unmount();
    client.clear();
  });

  it('mostra acertos, matérias, simulados, redações com a ressalva e o tempo de foco', async () => {
    await renderScreen(
      summary({
        questions: {
          total: { answered: 22, correct: 12 },
          byArea: [
            { area: 'matematica', answered: 12, correct: 9 },
            { area: 'humanas', answered: 0, correct: 0 },
          ],
          bySubject: [fractions, ecology],
          strongestSubject: fractions,
          weakestSubject: ecology,
        },
        mockExams: {
          completed: 1,
          recent: [
            { mockExamId: 'm1', exam: 'enem', year: 2030, stage: '1º dia', foreignLanguage: null, correct: 58, total: 90, createdAt: '2030-11-02T15:00:00.000Z' },
          ],
        },
        essays: {
          corrected: 1,
          byRubric: [
            {
              rubricId: 'enem',
              recent: [
                {
                  essayId: 'e1',
                  total: 760,
                  criteria: [
                    { id: 'C1', name: 'Norma escrita', score: 360, maxScore: 500 },
                    { id: 'C2', name: 'Argumentação', score: 400, maxScore: 500 },
                  ],
                  createdAt: '2030-11-01T15:00:00.000Z',
                },
              ],
            },
          ],
        },
        focus: { days: [{ date: '2030-11-02', focusSeconds: 4500, sessions: 3 }], last30DaysSeconds: 7200 },
        reviewDueCount: 2,
        asOf: new Date(Date.now() - 5 * 60_000).toISOString(),
      }),
    );

    expect(await screen.findByText('12 certas em 22 questões')).toBeOnTheScreen();
    expect(screen.getByText('Atualizado há 5 min')).toBeOnTheScreen();
    expect(screen.getByLabelText('Matemática: 9 de 12 questões certas')).toBeOnTheScreen();
    expect(screen.getByLabelText('Humanas: sem respostas')).toBeOnTheScreen();
    expect(screen.getByText('Matéria mais forte')).toBeOnTheScreen();
    expect(screen.getByText('58 de 90 acertos · 02/11')).toBeOnTheScreen();
    expect(screen.getByText('760 de 1000')).toBeOnTheScreen();
    expect(screen.getByText('360 de 500')).toBeOnTheScreen();
    expect(screen.getByText('Notas estimadas por correção de IA. Não substituem a nota oficial da prova.')).toBeOnTheScreen();
    expect(screen.getByLabelText('sáb 02/11: 1h15, 3 sessões')).toBeOnTheScreen();
    expect(screen.getByText('2h00 nos últimos 30 dias')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Revisar 2 erros de hoje' }));
    expect(onReview).toHaveBeenCalled();
  });

  it('sem nenhum dado, diz como começar em vez de mostrar zeros', async () => {
    await renderScreen();

    expect(await screen.findByText('Você ainda não tem dados de desempenho')).toBeOnTheScreen();
    expect(screen.queryByText(/\b0\b/)).not.toBeOnTheScreen();
  });

  it('sem conexão, não mostra número nenhum e deixa revisar os erros', async () => {
    mockOnline = false;
    await renderScreen();

    expect(screen.getByText('O desempenho precisa de internet. A revisão de erros funciona sem ela.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Revisar erros' }));
    expect(onReview).toHaveBeenCalled();
  });

  it('com o servidor fora, oferece tentar de novo', async () => {
    mockGet.mockRejectedValue(new Error('fora'));
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    await render(
      <QueryClientProvider client={client}>
        <PerformanceScreen onClose={jest.fn()} onReview={onReview} />
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toBeOnTheScreen();
  });
});
