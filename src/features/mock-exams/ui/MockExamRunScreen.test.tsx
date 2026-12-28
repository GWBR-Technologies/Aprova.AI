import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import type { CommandEnvelope } from '@contracts/commands/command-envelope';
import type { CompleteMockExamPayload } from '@contracts/commands/complete-mock-exam.command';
import type { Question } from '@contracts/queries/get-exam-paper-questions.query';

import type { MockAttempt, MockAttemptProgress } from '@/core/storage/mock-attempt';

import { MockExamRunScreen } from './MockExamRunScreen';

type Enqueued = { userId: string; route: string; resourceId: string; command: CommandEnvelope<CompleteMockExamPayload> };

const mockReplace = jest.fn();
const mockLoadAttempt = jest.fn<Promise<MockAttempt | null>, [string]>();
const mockSave = jest.fn<void, [string, MockAttemptProgress]>();
const mockClearAttempt = jest.fn();
const mockEnqueue = jest.fn<Promise<void>, [Enqueued]>();

jest.mock('@/core/content/instance', () => ({}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, back: jest.fn(), push: jest.fn(), canGoBack: () => true }),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'command-1' }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: jest.fn() }));
jest.mock('@/core/outbox/instance', () => ({ enqueueCommand: (input: Enqueued) => mockEnqueue(input) }));
jest.mock('@/core/content/assets', () => ({ useContentAssets: () => ({}), clearExamAssets: jest.fn() }));
jest.mock('@/core/storage/mock-attempt', () => ({
  loadAttempt: (userId: string) => mockLoadAttempt(userId),
  saveProgress: (userId: string, progress: MockAttemptProgress) => mockSave(userId, progress),
  clearAttempt: (userId: string) => mockClearAttempt(userId),
}));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => false }));

const question = (questionId: string, number: number): Question => ({
  questionId,
  paperId: 'paper-1',
  number,
  foreignLanguage: null,
  area: 'matematica',
  subject: null,
  topicId: null,
  statement: [{ kind: 'text', text: `Conta inventada ${number}` }],
  options: [
    { id: 'A', content: [{ kind: 'text', text: 'Sete' }] },
    { id: 'B', content: [{ kind: 'text', text: 'Nove' }] },
  ],
  sourceUrl: 'https://example.com/prova',
  credit: 'Questão inventada',
});

const attempt = (startedMsAgo: number): MockAttempt => ({
  mockExamId: 'mock-1',
  paper: {
    paperId: 'paper-1',
    exam: 'enem',
    year: 2030,
    application: 'regular',
    stage: '2º dia',
    durationMinutes: 60,
    questionCount: 2,
    version: 1,
  },
  questions: [question('q1', 91), question('q2', 92)],
  foreignLanguage: null,
  startedAt: new Date(Date.now() - startedMsAgo).toISOString(),
  answers: {},
  index: 0,
});

let client: QueryClient;

async function renderScreen() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <MockExamRunScreen />
    </QueryClientProvider>,
  );
}

const option = (letter: string) => screen.getByRole('radio', { name: new RegExp(`^Alternativa ${letter}`) });

describe('MockExamRunScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLoadAttempt.mockResolvedValue(attempt(0));
    mockEnqueue.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    await screen.unmount();
    client.clear();
  });

  it('marca, desmarca e guarda cada resposta no aparelho, mesmo sem conexão', async () => {
    await renderScreen();
    await screen.findByText('Conta inventada 91');

    await fireEvent.press(option('A'));
    expect(mockSave).toHaveBeenLastCalledWith('user-1', { answers: { q1: 'A' }, index: 0 });
    expect(await screen.findByRole('radio', { checked: true })).toBeOnTheScreen();

    await fireEvent.press(option('A'));
    expect(mockSave).toHaveBeenLastCalledWith('user-1', { answers: {}, index: 0 });
    expect(screen.queryByText(/Correta|Incorreta/)).not.toBeOnTheScreen();
    // Durante a prova a licença é citada, sem link que tire o aluno dela.
    expect(screen.getByText('Questão inventada · Licença CC BY-ND 3.0')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Licença|prova oficial/ })).not.toBeOnTheScreen();
  });

  it('finaliza só depois de avisar das questões em branco, e envia todas', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderScreen();
    await screen.findByText('Conta inventada 91');
    await fireEvent.press(option('B'));
    await fireEvent.press(screen.getByRole('button', { name: 'Próxima' }));

    await fireEvent.press(await screen.findByRole('button', { name: 'Finalizar' }));

    expect(alert.mock.calls[0][1]).toContain('1 questão está em branco');
    expect(mockEnqueue).not.toHaveBeenCalled();
    await act(async () => alert.mock.calls[0][2]?.[1].onPress?.());

    const sent = mockEnqueue.mock.calls[0][0];
    expect(sent).toMatchObject({ userId: 'user-1', route: 'complete-mock-exam', resourceId: 'mock-1' });
    expect(sent.command.payload.answers).toEqual([
      { questionId: 'q1', selectedOption: 'B' },
      { questionId: 'q2', selectedOption: null },
    ]);
    expect(mockClearAttempt).toHaveBeenCalledWith('user-1');
    expect(mockReplace).toHaveBeenCalledWith('/simulado/resultado/mock-1');
    alert.mockRestore();
  });

  it('depois do tempo avisa e não bloqueia', async () => {
    mockLoadAttempt.mockResolvedValue(attempt(61 * 60_000));
    await renderScreen();

    expect(await screen.findByText(/Tempo esgotado há 01:0\d/)).toBeOnTheScreen();
    await fireEvent.press(option('A'));
    expect(mockSave).toHaveBeenCalled();
  });

  it('sem simulado em andamento, diz isso', async () => {
    mockLoadAttempt.mockResolvedValue(null);
    await renderScreen();

    expect(await screen.findByText('Nenhum simulado em andamento')).toBeOnTheScreen();
  });
});
