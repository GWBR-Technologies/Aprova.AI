import { readTimerAlertEnabled, saveTimerAlertEnabled, scheduleTimerAlert } from './timer-alert';

const mockSchedule = jest.fn(async (_request: unknown) => 'id');
const mockCancel = jest.fn(async (_identifier: string) => undefined);
const mockStore = new Map<string, string>();

jest.mock('expo-notifications', () => ({
  scheduleNotificationAsync: (request: unknown) => mockSchedule(request),
  cancelScheduledNotificationAsync: (identifier: string) => mockCancel(identifier),
  setNotificationChannelAsync: async () => undefined,
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
  AndroidImportance: { DEFAULT: 3 },
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockStore.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockStore.set(key, value),
  deleteItemAsync: async (key: string) => void mockStore.delete(key),
}));

const flush = () => jest.advanceTimersByTimeAsync(0);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-10-31T15:00:00Z') });
  jest.clearAllMocks();
  mockStore.clear();
});

afterEach(() => jest.useRealTimers());

describe('scheduleTimerAlert', () => {
  it('agenda o aviso do fim da fase e cancela quando o aluno desiste antes', async () => {
    const cancel = scheduleTimerAlert(1500, 'break');
    await flush();

    expect(mockSchedule).toHaveBeenCalledWith({
      identifier: `timer:${Date.parse('2026-10-31T15:25:00Z')}`,
      content: { title: 'Hora da pausa', body: 'Seu tempo de foco terminou.', data: { local: true }, sound: true },
      trigger: { type: 'timeInterval', seconds: 1500, channelId: 'study' },
    });

    await jest.advanceTimersByTimeAsync(60_000);
    cancel();
    await flush();

    expect(mockCancel).toHaveBeenCalledWith(`timer:${Date.parse('2026-10-31T15:25:00Z')}`);
  });

  it('não cancela o aviso de uma fase que acabou', async () => {
    const cancel = scheduleTimerAlert(300, 'focus');
    await jest.advanceTimersByTimeAsync(299_000);

    cancel();
    await flush();

    expect(mockCancel).not.toHaveBeenCalled();
  });

  it('não agenda fase sem duração', async () => {
    scheduleTimerAlert(0, 'focus')();
    await flush();

    expect(mockSchedule).not.toHaveBeenCalled();
    expect(mockCancel).not.toHaveBeenCalled();
  });
});

describe('escolha do aviso no aparelho', () => {
  it('começa desligada e vale por aluno', async () => {
    await expect(readTimerAlertEnabled('u1')).resolves.toBe(false);

    await saveTimerAlertEnabled('u1', true);
    await expect(readTimerAlertEnabled('u1')).resolves.toBe(true);
    await expect(readTimerAlertEnabled('u2')).resolves.toBe(false);

    await saveTimerAlertEnabled('u1', false);
    await expect(readTimerAlertEnabled('u1')).resolves.toBe(false);
  });
});
