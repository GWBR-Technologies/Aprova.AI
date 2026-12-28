import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { StudyProfileView } from '@contracts/queries/get-study-profile.query';

import { OnboardingScreen } from './OnboardingScreen';

const mockApiGet = jest.fn<Promise<unknown>, [string]>();
const mockDeliver = jest.fn<Promise<'received' | 'failed'>, unknown[]>();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
jest.mock('@/core/outbox/instance', () => ({ listOutbox: async () => [] }));
jest.mock('@/core/outbox/commands', () => ({
  ...jest.requireActual<object>('@/core/outbox/commands'),
  deliverCommand: (...args: unknown[]) => mockDeliver(...args),
}));

const empty: StudyProfileView = {
  targetExam: null,
  examHorizon: null,
  examHorizonSetAt: null,
  dailyStudyMinutes: null,
  hardestArea: null,
  scoreGoals: { enem: null, fuvest: null, unicamp: null },
  pushEnabled: null,
  dailyReminderEnabled: null,
  pomodoro: null,
  asOf: '2026-10-31T12:00:00Z',
};

let client: QueryClient;

// As consultas avisam a tela num temporizador: espera esse aviso dentro do act.
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

async function renderOnboarding() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <OnboardingScreen />
    </QueryClientProvider>,
  );
  await settle();
}

async function answer(...labels: string[]) {
  for (const label of labels) {
    await fireEvent.press(screen.getByRole('radio', { name: label }));
    await fireEvent.press(screen.getByRole('button', { name: /Continuar|Salvar respostas/ }));
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  mockApiGet.mockResolvedValue(empty);
  mockDeliver.mockResolvedValue('received');
});

afterEach(() => client.clear());

describe('OnboardingScreen', () => {
  it('envia as quatro respostas com os valores do contrato', async () => {
    await renderOnboarding();

    await answer('Unicamp', 'Entre 3 e 6 meses', 'Cerca de 2 horas', 'Matemática');
    await settle();

    expect(mockDeliver).toHaveBeenCalledWith('user-1', 'update-study-profile', {
      targetExam: 'unicamp',
      examHorizon: '3-to-6-months',
      dailyStudyMinutes: 120,
      hardestArea: 'matematica',
    });
    expect(mockBack).toHaveBeenCalled();
  });

  it('vem preenchido com o que já está no perfil', async () => {
    mockApiGet.mockResolvedValue({ ...empty, targetExam: 'fuvest' });
    await renderOnboarding();

    expect(await screen.findByRole('radio', { name: 'Fuvest', checked: true })).toBeOnTheScreen();
  });

  it('Voltar retorna à pergunta anterior sem sair da tela', async () => {
    await renderOnboarding();
    await answer('Enem');

    await fireEvent.press(screen.getByRole('button', { name: 'Voltar' }));

    expect(screen.getByText('Pergunta 1 de 4')).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('mantém as respostas e avisa quando o envio é recusado', async () => {
    mockDeliver.mockResolvedValue('failed');
    await renderOnboarding();

    await answer('Enem', 'Ainda não sei', 'Até 30 minutos', 'Linguagens');

    expect(await screen.findByText('Não foi possível salvar suas respostas. Tente de novo.')).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
  });
});
