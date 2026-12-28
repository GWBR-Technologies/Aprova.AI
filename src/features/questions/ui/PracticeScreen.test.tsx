import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { AnswerQuestionPayload } from '@contracts/commands/answer-question.command';
import type { CommandEnvelope } from '@contracts/commands/command-envelope';
import type { PracticeQuestion, PracticeQuestionsView } from '@contracts/queries/get-practice-questions.query';

import { PracticeScreen } from './PracticeScreen';

type Enqueued = { userId: string; route: string; command: CommandEnvelope<AnswerQuestionPayload> };

const mockApiGet = jest.fn<Promise<unknown>, [string]>();
const mockEnqueue = jest.fn<Promise<void>, [Enqueued]>();

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), push: jest.fn(), canGoBack: () => true }),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'command-1' }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
jest.mock('@/core/outbox/instance', () => ({ enqueueCommand: (input: Enqueued) => mockEnqueue(input) }));
jest.mock('@/core/content/assets', () => ({ useContentAssets: () => ({}) }));
jest.mock('@/hooks/use-read-aloud', () => ({ useReadAloud: () => ({ speaking: false, toggle: jest.fn() }) }));
let mockOnline = true;
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));

const question = (questionId: string, number: number, explanation: PracticeQuestion['explanation'] = null): PracticeQuestion => ({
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
  credit: 'Questão inventada para teste',
  year: 2030,
  stage: '2º dia',
  correctOption: 'B',
  answerKeyVersion: 3,
  explanation,
});

const view = (items: PracticeQuestion[], nextAfter: string | null = null): PracticeQuestionsView => ({
  items,
  nextAfter,
  asOf: '2030-11-01T12:00:00Z',
});

let client: QueryClient;

async function renderScreen() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <PracticeScreen exam="enem" area="matematica" onClose={jest.fn()} />
    </QueryClientProvider>,
  );
}

const option = (letter: string) => screen.getByRole('radio', { name: new RegExp(`^Alternativa ${letter}`) });

describe('PracticeScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOnline = true;
    mockEnqueue.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    await screen.unmount();
    client.clear();
  });

  it('corrige na hora, registra a resposta com a versão do gabarito e segue', async () => {
    mockApiGet.mockResolvedValue(view([question('q1', 1), question('q2', 2, [{ kind: 'text', text: 'Porque sim.' }])]));
    await renderScreen();
    await screen.findByText('Conta inventada 1');
    expect(mockApiGet).toHaveBeenCalledWith('/v1/questions?exam=enem&area=matematica');

    await fireEvent.press(option('A'));
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar resposta' }));

    expect(screen.getByText('Resposta incorreta. A certa é a B.')).toBeOnTheScreen();
    // Sem explicação publicada, não há cartão de explicação.
    expect(screen.queryByText(/Por que a alternativa/)).not.toBeOnTheScreen();
    expect(mockEnqueue.mock.calls[0][0]).toMatchObject({
      userId: 'user-1',
      route: 'answer-question',
      command: { payload: { questionId: 'q1', selectedOption: 'A', answerKeyVersion: 3 } },
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Próxima questão' }));
    await fireEvent.press(option('B'));
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar resposta' }));

    expect(screen.getByText('Resposta correta.')).toBeOnTheScreen();
    expect(screen.getByText('Porque sim.')).toBeOnTheScreen();
    expect(screen.getByText('Questão inventada para teste')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Próxima questão' }));
    expect(screen.getByText('Fim das questões')).toBeOnTheScreen();
  });

  it('pede a página seguinte antes de a atual acabar', async () => {
    mockApiGet.mockImplementation(async (path) =>
      path.includes('after=') ? view([question('q2', 2)]) : view([question('q1', 1)], 'q1'),
    );
    await renderScreen();
    await screen.findByText('Conta inventada 1');

    await fireEvent.press(option('A'));
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar resposta' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Próxima questão' }));

    expect(await screen.findByText('Conta inventada 2')).toBeOnTheScreen();
    expect(mockApiGet).toHaveBeenLastCalledWith('/v1/questions?exam=enem&area=matematica&after=q1');
  });

  it('sem questão publicada mostra o estado vazio', async () => {
    mockApiGet.mockResolvedValue(view([]));
    await renderScreen();

    expect(await screen.findByText('Nenhuma questão publicada')).toBeOnTheScreen();
  });
});
