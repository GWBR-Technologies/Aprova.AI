import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ScoreGoalScreen } from './ScoreGoalScreen';

const mockApiGet = jest.fn<Promise<unknown>, [string]>();
const mockDeliver = jest.fn<Promise<'received' | 'failed'>, unknown[]>();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
jest.mock('@/core/outbox/instance', () => ({ listOutbox: async () => [] }));
jest.mock('@/core/outbox/commands', () => ({
  ...jest.requireActual<object>('@/core/outbox/commands'),
  deliverCommand: (...args: unknown[]) => mockDeliver(...args),
}));

let client: QueryClient;

// As consultas avisam a tela num temporizador: espera esse aviso dentro do act.
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

async function renderGoal(preview = false) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <ScoreGoalScreen preview={preview} />
    </QueryClientProvider>,
  );
  await settle();
}

beforeEach(() => {
  jest.clearAllMocks();
  mockDeliver.mockResolvedValue('received');
  mockApiGet.mockResolvedValue({ scoreGoals: { enem: 640, fuvest: null, unicamp: null } });
});

afterEach(() => client.clear());

describe('ScoreGoalScreen', () => {
  it('mostra o objetivo guardado, sem estimativa fora da prévia, e envia só o que mudou', async () => {
    await renderGoal();

    expect(await screen.findByText('640')).toBeOnTheScreen();
    expect(screen.queryByText(/Estimativa|Sua distância/)).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Salvar objetivo' })).toBeDisabled();

    await fireEvent.press(screen.getByRole('button', { name: 'Aumentar Objetivo de nota' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar objetivo' }));
    await settle();

    expect(mockDeliver).toHaveBeenCalledWith('user-1', 'update-study-profile', { scoreGoals: { enem: 650 } });
  });

  it('sem objetivo não mostra número até o aluno tocar', async () => {
    await renderGoal();
    await screen.findByText('640');

    expect(screen.getByText('de 1000 pontos')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Fuvest' }));
    expect(screen.getByLabelText('Objetivo de nota: —')).toBeOnTheScreen();
    expect(screen.queryByText('de 1000 pontos')).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Aumentar Objetivo de nota' }));
    expect(screen.getByLabelText('Objetivo de nota: 700')).toBeOnTheScreen();
  });

  it('na prévia mostra a distância com a estimativa de exemplo', async () => {
    await renderGoal(true);

    expect(await screen.findByText('Estimativa atual')).toBeOnTheScreen();
  });
});
