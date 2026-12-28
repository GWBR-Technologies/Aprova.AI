import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { StudyScheduleView } from '@contracts/queries/get-study-schedule.query';

import { ScheduleScreen } from './ScheduleScreen';

const mockApiGet = jest.fn<Promise<unknown>, [string]>();
const mockDeliver = jest.fn<Promise<'received' | 'failed'>, unknown[]>();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'b1111111-1111-4111-8111-111111111111' }));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
jest.mock('@/core/outbox/instance', () => ({ listOutbox: async () => [] }));
jest.mock('@/core/outbox/commands', () => ({
  ...jest.requireActual<object>('@/core/outbox/commands'),
  deliverCommand: (...args: unknown[]) => mockDeliver(...args),
}));

const saved: StudyScheduleView = {
  weekdays: [1, 3],
  blocks: [
    { blockId: 'a1111111-1111-4111-8111-111111111111', title: 'Redação', startTime: '19:00', durationMinutes: 75, weekdays: [1, 3], exam: 'fuvest' },
  ],
  asOf: '2026-10-31T12:00:00Z',
};

let client: QueryClient;

// As consultas avisam a tela num temporizador: espera esse aviso dentro do act.
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

async function renderSchedule() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <ScheduleScreen />
    </QueryClientProvider>,
  );
  await settle();
}

beforeEach(() => {
  jest.clearAllMocks();
  mockDeliver.mockResolvedValue('received');
  mockApiGet.mockImplementation(async (path) => (path === '/v1/me/study-schedule' ? saved : { targetExam: 'enem', scoreGoals: {} }));
});

afterEach(() => client.clear());

describe('ScheduleScreen', () => {
  it('mostra o cronograma guardado e só libera o salvar depois de uma mudança', async () => {
    await renderSchedule();

    expect(await screen.findByText('seg, qua · 19:00 · 1h15')).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: 'Segunda' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Domingo' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Salvar cronograma' })).toBeDisabled();
    expect(screen.queryByText(/lembrar/)).not.toBeOnTheScreen();
  });

  it('adiciona um bloco e envia o cronograma inteiro', async () => {
    await renderSchedule();

    await fireEvent.press(await screen.findByRole('button', { name: 'Adicionar bloco' }));
    expect(screen.getByRole('button', { name: 'Concluir bloco' })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('O que estudar'), '  Matemática  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Aumentar Horário' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Concluir bloco' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar cronograma' }));
    await settle();

    expect(mockDeliver).toHaveBeenCalledWith('user-1', 'save-study-schedule', {
      weekdays: [1, 3],
      blocks: [
        saved.blocks[0],
        { blockId: 'b1111111-1111-4111-8111-111111111111', title: 'Matemática', startTime: '18:15', durationMinutes: 30, weekdays: [1, 3], exam: 'enem' },
      ],
    });
    expect(mockBack).toHaveBeenCalled();
  });

  it('remove um bloco e avisa quando o servidor recusa o envio', async () => {
    mockDeliver.mockResolvedValue('failed');
    await renderSchedule();

    await fireEvent.press(await screen.findByRole('button', { name: /^Editar Redação/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Remover bloco' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar cronograma' }));
    await settle();

    expect(mockDeliver).toHaveBeenCalledWith('user-1', 'save-study-schedule', { weekdays: [1, 3], blocks: [] });
    expect(await screen.findByText('Não foi possível salvar o cronograma. Tente de novo.')).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('sem carregar o cronograma não oferece salvar, para não apagar o que existe', async () => {
    mockApiGet.mockRejectedValue(new Error('rede'));
    await renderSchedule();

    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Salvar cronograma' })).not.toBeOnTheScreen();
  });
});
