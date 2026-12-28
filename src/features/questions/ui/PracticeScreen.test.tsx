import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { AnswerQuestionPayload } from '@contracts/commands/answer-question.command';
import type { CommandEnvelope } from '@contracts/commands/command-envelope';
import type { PackQuestion } from '@contracts/content/content-pack';

import { contentQueryKey, type ContentLibrary } from '@/core/content/library';
import { contentPack, packQuestion, testLibrary } from '@/core/content/library.testing';

import { PracticeScreen } from './PracticeScreen';

type Enqueued = { userId: string; route: string; command: CommandEnvelope<AnswerQuestionPayload> };

const mockEnqueue = jest.fn<Promise<void>, [Enqueued]>();

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), push: jest.fn(), canGoBack: () => true }),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'command-1' }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
let mockLibrary: ContentLibrary;
jest.mock('@/core/content/instance', () => ({
  get library() {
    return mockLibrary;
  },
}));
jest.mock('@/core/outbox/instance', () => ({ enqueueCommand: (input: Enqueued) => mockEnqueue(input) }));
jest.mock('@/core/content/assets', () => ({ useContentAssets: () => ({ a: 'file:///imagem' }) }));
jest.mock('@/hooks/use-read-aloud', () => ({ useReadAloud: () => ({ speaking: false, toggle: jest.fn() }) }));
let mockOnline = true;
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));

function stock(...questions: PackQuestion[]) {
  mockLibrary = testLibrary(contentPack({ questions }));
}

const image = { kind: 'image' as const, assetId: 'a', description: 'Gráfico inventado' };
const flagged = (questionId: string, number: number) =>
  packQuestion(questionId, number, { statement: [image], requiresConnection: true });

let client: QueryClient;

const element = () => (
  <QueryClientProvider client={client}>
    <PracticeScreen exam="enem" area="matematica" onClose={jest.fn()} />
  </QueryClientProvider>
);

async function renderScreen() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(element());
}

/** A tela ouve a conexão: nos testes, um novo desenho faz esse papel. */
async function connect(online: boolean) {
  mockOnline = online;
  await screen.rerender(element());
}

const option = (letter: string) => screen.getByRole('radio', { name: new RegExp(`^Alternativa ${letter}`) });

async function answerAndGoOn() {
  await fireEvent.press(option('B'));
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar resposta' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Próxima questão' }));
}

const notice = 'Algumas questões precisam de internet e estão escondidas.';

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
    stock(packQuestion('q1', 1), packQuestion('q2', 2, { explanation: [{ kind: 'text', text: 'Porque sim.' }] }));
    await renderScreen();
    await screen.findByText('Conta inventada 1');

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
    expect(await screen.findByText('Conta inventada 2')).toBeOnTheScreen();
    await fireEvent.press(option('B'));
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar resposta' }));

    expect(screen.getByText('Resposta correta.')).toBeOnTheScreen();
    expect(screen.getByText('Porque sim.')).toBeOnTheScreen();
    expect(screen.getByText('Questão inventada para teste')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Próxima questão' }));
    expect(screen.getByText('Fim das questões')).toBeOnTheScreen();
  });

  it('sem conexão, pula as questões com imagem e esconde o link da prova', async () => {
    mockOnline = false;
    stock(flagged('q1', 1), packQuestion('q2', 2), flagged('q3', 3));
    await renderScreen();

    expect(await screen.findByText('Conta inventada 2')).toBeOnTheScreen();
    expect(screen.getByText(notice)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Abrir a prova oficial' })).not.toBeOnTheScreen();

    await answerAndGoOn();
    expect(screen.getByText('Fim das questões')).toBeOnTheScreen();
    expect(screen.getByText(notice)).toBeOnTheScreen();
  });

  it('se a conexão cai, a questão aberta continua e as próximas com imagem são puladas', async () => {
    stock(flagged('q1', 1), flagged('q2', 2), packQuestion('q3', 3));
    await renderScreen();
    await screen.findByRole('button', { name: 'Confirmar resposta' });

    await connect(false);
    expect(screen.getByLabelText('Gráfico inventado')).toBeOnTheScreen();
    await answerAndGoOn();

    expect(await screen.findByText('Conta inventada 3')).toBeOnTheScreen();
  });

  it('com todas as questões dependendo de internet, diz isso e começa quando a conexão volta', async () => {
    mockOnline = false;
    stock(flagged('q1', 1));
    await renderScreen();

    expect(await screen.findByText('Sem questões sem conexão')).toBeOnTheScreen();

    await connect(true);
    expect(await screen.findByLabelText('Gráfico inventado')).toBeOnTheScreen();
  });

  it('pula a questão retirada do acervo enquanto o aluno treinava', async () => {
    stock(packQuestion('q1', 1), packQuestion('q2', 2), packQuestion('q3', 3));
    await renderScreen();
    await screen.findByText('Conta inventada 1');

    await mockLibrary.apply(
      {
        schemaVersion: 1,
        reset: false,
        revision: 2,
        papers: [],
        questions: [],
        topics: [],
        removedPaperIds: [],
        removedQuestionIds: ['q2'],
        nextAfter: null,
        asOf: '',
      },
      true,
    );
    await act(() => client.invalidateQueries({ queryKey: contentQueryKey }));
    await answerAndGoOn();

    expect(await screen.findByText('Conta inventada 3')).toBeOnTheScreen();
  });

  it('sem questão publicada mostra o estado vazio', async () => {
    stock();
    await renderScreen();

    expect(await screen.findByText('Nenhuma questão publicada')).toBeOnTheScreen();
  });
});
