import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import type { FocusSummaryView, FocusTotals } from '@contracts/queries/get-focus-summary.query';
import type { StudyProfileView } from '@contracts/queries/get-study-profile.query';

import { FocusSettingsProvider } from '@/hooks/use-focus-settings';

import { FlowtimeScreen } from './FlowtimeScreen';
import { FocusMethodsScreen } from './FocusMethodsScreen';
import { LongBlocksScreen } from './LongBlocksScreen';
import { PomodoroConfigScreen } from './PomodoroConfigScreen';
import { PomodoroScreen } from './PomodoroScreen';

const mockApiGet = jest.fn<Promise<unknown>, [string]>();
const mockEnqueue = jest.fn<Promise<void>, [{ route: string; command: { payload: unknown } }]>(async () => undefined);
const mockDeliver = jest.fn(async (..._args: unknown[]) => 'received' as const);
const mockBack = jest.fn();
const mockCancelAlert = jest.fn();
const mockScheduleAlert = jest.fn((_seconds: number, _next: string) => mockCancelAlert);
let mockAlertsOn = false;

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), navigate: jest.fn(), back: mockBack, replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => '3f2b8c1e-5d4a-4b6f-9a7e-1c2d3e4f5a6b' }));
let mockOnline = true;
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));
jest.mock('@/core/reminders/timer-alert', () => ({
  scheduleTimerAlert: (seconds: number, next: string) => mockScheduleAlert(seconds, next),
  readTimerAlertEnabled: async () => mockAlertsOn,
}));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
jest.mock('@/core/outbox/instance', () => ({
  enqueueCommand: (input: { route: string; command: { payload: unknown } }) => mockEnqueue(input),
  listOutbox: async () => [],
}));
jest.mock('@/core/outbox/commands', () => ({
  ...jest.requireActual<object>('@/core/outbox/commands'),
  deliverCommand: (...args: unknown[]) => mockDeliver(...args),
}));

const zero: FocusTotals = { sessions: 0, completedSessions: 0, focusSeconds: 0, longestFocusSeconds: 0 };
const summary: FocusSummaryView = {
  date: '2026-10-31',
  total: { sessions: 3, completedSessions: 2, focusSeconds: 4500, longestFocusSeconds: 3000 },
  byMethod: {
    pomodoro: { sessions: 3, completedSessions: 2, focusSeconds: 4500, longestFocusSeconds: 3000 },
    '52-17': zero,
    flowtime: zero,
  },
  asOf: '2026-10-31T15:00:00Z',
};
const profile: StudyProfileView = {
  targetExam: null,
  examHorizon: null,
  examHorizonSetAt: null,
  dailyStudyMinutes: null,
  hardestArea: null,
  scoreGoals: { enem: null, fuvest: null, unicamp: null },
  pushEnabled: null,
  dailyReminderEnabled: null,
  pomodoro: { focusMinutes: 40, shortBreakMinutes: 8, longBreakMinutes: 20, sessionsUntilLongBreak: 3, soundEnabled: false },
  asOf: '2026-10-31T15:00:00Z',
};

let client: QueryClient;

async function show(ui: ReactElement) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <FocusSettingsProvider>{ui}</FocusSettingsProvider>
    </QueryClientProvider>,
  );
}

const sessions = () => mockEnqueue.mock.calls.filter(([input]) => input.route === 'record-routine-progress').map(([input]) => input.command.payload);

async function wait(seconds: number) {
  await act(async () => {
    jest.advanceTimersByTime(seconds * 1000);
  });
}

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-10-31T15:00:00Z') });
  jest.clearAllMocks();
  mockAlertsOn = false;
  mockOnline = true;
  mockApiGet.mockImplementation(async (path) => (path === '/v1/me/study-profile' ? profile : summary));
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

describe('totais de hoje', () => {
  it('mostra o que o servidor informou para o método, sem XP nem matéria fora da prévia', async () => {
    await show(<PomodoroScreen />);

    expect(await screen.findByLabelText('3 sessões hoje')).toBeOnTheScreen();
    expect(screen.getByLabelText('1h15 foco hoje')).toBeOnTheScreen();
    expect(screen.getByLabelText('50min maior sessão')).toBeOnTheScreen();
    expect(screen.queryByText(/XP|Estudando:/)).not.toBeOnTheScreen();
  });

  it('sem conexão, esconde os totais do servidor e segue gravando', async () => {
    mockOnline = false;
    await show(<PomodoroScreen />);

    expect(screen.getByText('Os totais de hoje aparecem com internet.')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/sessões hoje/)).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Iniciar' })).toBeEnabled();
  });

  it('avisa quando o resumo não carrega', async () => {
    mockApiGet.mockRejectedValue(new Error('rede'));
    await show(<FlowtimeScreen />);

    expect(await screen.findByText(/Não foi possível carregar o resumo de hoje/)).toBeOnTheScreen();
  });

  it('na prévia mostra a matéria de exemplo', async () => {
    await show(<LongBlocksScreen preview />);

    expect(screen.getByText(/Estudando:/)).toBeOnTheScreen();
  });
});

describe('gravação das sessões', () => {
  it('grava o foco concluído com a duração da fase e as pausas somadas', async () => {
    await show(<LongBlocksScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Iniciar' }));
    await wait(60);
    await fireEvent.press(screen.getByRole('button', { name: 'Pausar' }));
    await wait(30);
    await fireEvent.press(screen.getByRole('button', { name: 'Iniciar' }));
    await wait(52 * 60);

    expect(sessions()).toEqual([
      { method: '52-17', startedAt: '2026-10-31T15:00:00.000Z', focusSeconds: 52 * 60, breakSeconds: 30, completed: true },
    ]);
  });

  it('pular ou reiniciar grava o foco interrompido; fase não iniciada não grava nada', async () => {
    await show(<LongBlocksScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Pular para a próxima fase' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Pular para a próxima fase' }));
    expect(sessions()).toEqual([]);

    await fireEvent.press(screen.getByRole('button', { name: 'Iniciar' }));
    await wait(90);
    await fireEvent.press(screen.getByRole('button', { name: 'Reiniciar fase' }));

    expect(sessions()).toEqual([expect.objectContaining({ focusSeconds: 90, completed: false })]);
  });

  it('sair da tela no meio do foco grava o que foi feito', async () => {
    const view = await show(<PomodoroScreen />);
    await screen.findByLabelText('3 sessões hoje');

    await fireEvent.press(screen.getByRole('button', { name: 'Iniciar' }));
    await wait(120);
    await act(async () => view.unmount());

    expect(sessions()).toEqual([expect.objectContaining({ method: 'pomodoro', focusSeconds: 120, completed: false })]);
  });

  it('no Flowtime, terminar e descansar conclui a sessão', async () => {
    await show(<FlowtimeScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Iniciar foco' }));
    await wait(600);
    await fireEvent.press(screen.getByRole('button', { name: 'Terminar e descansar' }));

    expect(sessions()).toEqual([expect.objectContaining({ method: 'flowtime', focusSeconds: 600, breakSeconds: 0, completed: true })]);
  });
});

describe('aviso de fim de fase', () => {
  it('sem o aluno ligar, nenhum aviso é agendado', async () => {
    await show(<LongBlocksScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Iniciar' }));
    await wait(60);

    expect(mockScheduleAlert).not.toHaveBeenCalled();
  });

  it('agenda o fim da fase, desiste na pausa e refaz com o tempo que falta', async () => {
    mockAlertsOn = true;
    await show(<LongBlocksScreen />);
    await wait(0);

    await fireEvent.press(screen.getByRole('button', { name: 'Iniciar' }));
    expect(mockScheduleAlert.mock.calls).toEqual([[52 * 60, 'break']]);

    await wait(60);
    await fireEvent.press(screen.getByRole('button', { name: 'Pausar' }));
    expect(mockCancelAlert).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Iniciar' }));
    expect(mockScheduleAlert).toHaveBeenLastCalledWith(51 * 60, 'break');
  });

  it('ao virar a fase, agenda o aviso da seguinte', async () => {
    mockAlertsOn = true;
    await show(<LongBlocksScreen />);
    await wait(0);

    await fireEvent.press(screen.getByRole('button', { name: 'Iniciar' }));
    await wait(52 * 60);

    expect(mockScheduleAlert.mock.calls).toEqual([
      [52 * 60, 'break'],
      [17 * 60, 'focus'],
    ]);
  });

  it('no Flowtime, só a pausa sugerida avisa, e voltar ao foco desiste', async () => {
    mockAlertsOn = true;
    await show(<FlowtimeScreen />);
    await wait(0);

    await fireEvent.press(screen.getByRole('button', { name: 'Iniciar foco' }));
    await wait(600);
    expect(mockScheduleAlert).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Terminar e descansar' }));
    expect(mockScheduleAlert.mock.calls).toEqual([[120, 'focus']]);

    await fireEvent.press(screen.getByRole('button', { name: 'Voltar ao foco' }));
    expect(mockCancelAlert).toHaveBeenCalled();
  });
});

describe('tempos do Pomodoro no perfil', () => {
  it('usa os tempos guardados e salva o ajuste', async () => {
    await show(<PomodoroConfigScreen />);

    expect(await screen.findByText('40 min')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Aumentar Foco' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }));

    expect(mockDeliver).toHaveBeenCalledWith('user-1', 'update-study-profile', {
      pomodoro: { focusMinutes: 41, shortBreakMinutes: 8, longBreakMinutes: 20, sessionsUntilLongBreak: 3, soundEnabled: false },
    });
    expect(mockBack).toHaveBeenCalled();
  });

  it('só oferece o ajuste de som na prévia, porque o som ainda não existe', async () => {
    await show(<PomodoroConfigScreen />);
    await screen.findByText('40 min');

    expect(screen.queryByText('Som ao trocar de fase')).not.toBeOnTheScreen();
  });
});

describe('FocusMethodsScreen', () => {
  it('fora da prévia não afirma nada sobre o uso do aluno', async () => {
    await show(<FocusMethodsScreen />);

    expect(screen.queryByText(/Você respondeu|SEU RITMO ATUAL/)).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Flowtime: sem tempo fixo' })).toBeOnTheScreen();
  });
});
