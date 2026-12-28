import type { StudyBlock } from '@contracts/queries/get-study-schedule.query';

import { MAX_REMINDERS, reminderSlots, syncStudyReminders } from './study-reminders';

const mockScheduled = jest.fn<Promise<{ identifier: string }[]>, []>();
const mockSchedule = jest.fn(async (_request: unknown) => 'id');
const mockCancel = jest.fn(async (_identifier: string) => undefined);
const mockChannel = jest.fn(async (..._args: unknown[]) => undefined);

jest.mock('expo-notifications', () => ({
  getAllScheduledNotificationsAsync: () => mockScheduled(),
  scheduleNotificationAsync: (request: unknown) => mockSchedule(request),
  cancelScheduledNotificationAsync: (identifier: string) => mockCancel(identifier),
  setNotificationChannelAsync: (...args: unknown[]) => mockChannel(...args),
  SchedulableTriggerInputTypes: { WEEKLY: 'weekly' },
  AndroidImportance: { DEFAULT: 3 },
}));

const block = (title: string, startTime: string, weekdays: StudyBlock['weekdays']): StudyBlock => ({
  blockId: title,
  title,
  startTime,
  durationMinutes: 50,
  weekdays,
  exam: 'enem',
});

beforeEach(() => {
  jest.clearAllMocks();
  mockScheduled.mockResolvedValue([]);
});

describe('reminderSlots', () => {
  it('faz um aviso por dia e horário, na ordem da semana, juntando os blocos do mesmo horário', () => {
    const slots = reminderSlots([block('Redação', '19:30', [3, 1]), block('Química', '07:05', [1]), block('Física', '19:30', [1])]);

    expect(slots).toEqual([
      { weekday: 1, hour: 7, minute: 5, titles: ['Química'] },
      { weekday: 1, hour: 19, minute: 30, titles: ['Redação', 'Física'] },
      { weekday: 3, hour: 19, minute: 30, titles: ['Redação'] },
    ]);
  });
});

describe('syncStudyReminders', () => {
  it('troca só os lembretes dos blocos, deixando o aviso do cronômetro', async () => {
    mockScheduled.mockResolvedValue([{ identifier: 'block:1:7:0' }, { identifier: 'timer:123' }]);

    await syncStudyReminders([block('Química', '07:05', [0, 6])]);

    expect(mockCancel.mock.calls).toEqual([['block:1:7:0']]);
    // Domingo é 0 no contrato e 1 no sistema.
    expect(mockSchedule.mock.calls.map(([request]) => request)).toEqual([
      {
        identifier: 'block:0:7:5',
        content: { title: 'Hora de estudar', body: 'Química', data: { local: true }, sound: true },
        trigger: { type: 'weekly', weekday: 1, hour: 7, minute: 5, channelId: 'study' },
      },
      {
        identifier: 'block:6:7:5',
        content: { title: 'Hora de estudar', body: 'Química', data: { local: true }, sound: true },
        trigger: { type: 'weekly', weekday: 7, hour: 7, minute: 5, channelId: 'study' },
      },
    ]);
  });

  it('sem blocos, só apaga', async () => {
    mockScheduled.mockResolvedValue([{ identifier: 'block:1:7:0' }]);

    await syncStudyReminders([]);

    expect(mockCancel).toHaveBeenCalledWith('block:1:7:0');
    expect(mockSchedule).not.toHaveBeenCalled();
  });

  it('não passa do limite de avisos agendados do aparelho', async () => {
    const many = Array.from({ length: 20 }, (_, index) =>
      block(`Bloco ${index}`, `${String(index).padStart(2, '0')}:00`, [0, 1, 2, 3, 4, 5, 6]),
    );

    await syncStudyReminders(many);

    expect(mockSchedule).toHaveBeenCalledTimes(MAX_REMINDERS);
  });

  it('uma troca espera a anterior, mesmo que ela falhe', async () => {
    mockScheduled.mockRejectedValueOnce(new Error('sistema'));

    const first = syncStudyReminders([block('A', '08:00', [1])]);
    const second = syncStudyReminders([block('B', '09:00', [1])]);

    await expect(first).rejects.toThrow('sistema');
    await second;
    expect(mockSchedule).toHaveBeenCalledTimes(1);
    expect(mockSchedule).toHaveBeenCalledWith(expect.objectContaining({ identifier: 'block:1:9:0' }));
  });
});
