import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react-native';

import type { StudyBlock } from '@contracts/queries/get-study-schedule.query';

import { studyProfileKey } from '@/core/study/profile';

import { ReminderSync } from './ReminderSync';

const mockApiGet = jest.fn<Promise<unknown>, [string]>();
const mockSync = jest.fn(async (_blocks: StudyBlock[]) => undefined);
const mockGetPermissions = jest.fn();

jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
jest.mock('@/core/outbox/commands', () => ({ pendingPayloads: async () => [] }));
jest.mock('@/core/reminders/study-reminders', () => ({ syncStudyReminders: (blocks: StudyBlock[]) => mockSync(blocks) }));
jest.mock('expo-notifications', () => ({ getPermissionsAsync: () => mockGetPermissions() }));

const blocks: StudyBlock[] = [{ blockId: 'b1', title: 'Química', startTime: '19:00', durationMinutes: 50, weekdays: [1], exam: 'enem' }];

let client: QueryClient;

async function show(enabled: boolean | null) {
  mockApiGet.mockImplementation(async (path) =>
    path === '/v1/me/study-profile' ? { dailyReminderEnabled: enabled, scoreGoals: {} } : { weekdays: [1], blocks },
  );
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <ReminderSync userId="user-1" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetPermissions.mockResolvedValue({ granted: true, canAskAgain: true });
});

afterEach(() => client.clear());

describe('ReminderSync', () => {
  it('ligado e com permissão, agenda os blocos do cronograma', async () => {
    await show(true);

    await waitFor(() => expect(mockSync).toHaveBeenCalledWith(blocks));
  });

  it.each([false, null])('desligado (%s), apaga os lembretes sem ler o cronograma', async (enabled) => {
    await show(enabled);

    await waitFor(() => expect(mockSync).toHaveBeenCalledWith([]));
    expect(mockApiGet).not.toHaveBeenCalledWith('/v1/me/study-schedule');
  });

  it('quando o aluno desliga, apaga o que estava agendado', async () => {
    await show(true);
    await waitFor(() => expect(mockSync).toHaveBeenCalledWith(blocks));

    await act(async () => {
      client.setQueryData(studyProfileKey('user-1'), { dailyReminderEnabled: false, scoreGoals: {} });
    });

    await waitFor(() => expect(mockSync).toHaveBeenLastCalledWith([]));
  });

  it('sem permissão, não agenda', async () => {
    mockGetPermissions.mockResolvedValue({ granted: false, canAskAgain: true });
    await show(true);

    await waitFor(() => expect(mockApiGet).toHaveBeenCalledWith('/v1/me/study-schedule'));
    await act(async () => undefined);

    expect(mockSync).not.toHaveBeenCalled();
  });

  it('sem conseguir ler o perfil, deixa os lembretes como estão', async () => {
    mockApiGet.mockRejectedValue(new Error('rede'));
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    await render(
      <QueryClientProvider client={client}>
        <ReminderSync userId="user-1" />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(mockApiGet).toHaveBeenCalled());
    await act(async () => undefined);

    expect(mockSync).not.toHaveBeenCalled();
  });
});
