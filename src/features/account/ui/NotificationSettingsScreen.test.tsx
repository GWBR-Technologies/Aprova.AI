import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { NotificationSettingsScreen } from './NotificationSettingsScreen';

const mockApiGet = jest.fn<Promise<unknown>, [string]>();
const mockDeliver = jest.fn(async (..._args: unknown[]) => 'received');
const mockGetPermissions = jest.fn();
const mockRequestPermissions = jest.fn();
const mockStore = new Map<string, string>();

jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));
jest.mock('@/core/outbox/commands', () => ({
  deliverCommand: (...args: unknown[]) => mockDeliver(...args),
  pendingPayloads: async () => [],
}));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: () => mockGetPermissions(),
  requestPermissionsAsync: () => mockRequestPermissions(),
  setNotificationChannelAsync: async () => undefined,
  AndroidImportance: { DEFAULT: 3 },
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockStore.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockStore.set(key, value),
  deleteItemAsync: async (key: string) => void mockStore.delete(key),
}));

const profile = { dailyReminderEnabled: null, scoreGoals: {} };
const reminders = 'Lembrar dos blocos do cronograma';
const timer = 'Avisar o fim das fases do cronômetro';
const denied = /Este aparelho não está permitindo/;

let permission: { granted: boolean; canAskAgain: boolean };
let client: QueryClient;

async function show() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <NotificationSettingsScreen />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByRole('switch', { name: reminders })).toBeEnabled());
  await waitFor(() => expect(screen.getByRole('switch', { name: timer })).toBeEnabled());
}

const toggle = (name: string, value: boolean) => fireEvent(screen.getByRole('switch', { name }), 'valueChange', value);

beforeEach(() => {
  jest.clearAllMocks();
  mockStore.clear();
  permission = { granted: false, canAskAgain: true };
  mockApiGet.mockResolvedValue(profile);
  mockGetPermissions.mockImplementation(async () => permission);
  mockRequestPermissions.mockImplementation(async () => {
    permission = { granted: true, canAskAgain: true };
    return permission;
  });
});

afterEach(() => client.clear());

describe('NotificationSettingsScreen', () => {
  it('começa com tudo desligado, sem pedir permissão nem falar dela', async () => {
    await show();

    expect(screen.getByRole('switch', { name: reminders })).not.toBeChecked();
    expect(screen.getByRole('switch', { name: timer })).not.toBeChecked();
    expect(screen.queryByText(denied)).not.toBeOnTheScreen();
    expect(mockRequestPermissions).not.toHaveBeenCalled();
  });

  it('ligar os lembretes pede a permissão e salva no perfil', async () => {
    await show();

    await toggle(reminders, true);

    await waitFor(() => expect(screen.getByRole('switch', { name: reminders })).toBeChecked());
    expect(mockRequestPermissions).toHaveBeenCalledTimes(1);
    expect(mockDeliver).toHaveBeenCalledWith('user-1', 'update-study-profile', { dailyReminderEnabled: true });
  });

  it('ligar o aviso do cronômetro guarda a escolha no aparelho, sem comando ao servidor', async () => {
    await show();

    await toggle(timer, true);

    await waitFor(() => expect(screen.getByRole('switch', { name: timer })).toBeChecked());
    expect(mockStore.get('timer-alert.user-1')).toBe('on');
    expect(mockDeliver).not.toHaveBeenCalled();
  });

  it('sem a permissão, continua desligado e leva aos ajustes do aparelho', async () => {
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    mockRequestPermissions.mockImplementation(async () => {
      permission = { granted: false, canAskAgain: false };
      return permission;
    });
    await show();

    await toggle(reminders, true);

    await fireEvent.press(await screen.findByRole('button', { name: 'Abrir os ajustes do aparelho' }));
    expect(openSettings).toHaveBeenCalled();
    expect(screen.getByRole('switch', { name: reminders })).not.toBeChecked();
    expect(mockDeliver).not.toHaveBeenCalled();
  });

  it('com o aviso ligado em um aparelho que ainda não foi consultado, oferece permitir', async () => {
    mockApiGet.mockResolvedValue({ ...profile, dailyReminderEnabled: true });
    await show();

    await fireEvent.press(await screen.findByRole('button', { name: 'Permitir notificações' }));

    await waitFor(() => expect(screen.queryByText(denied)).not.toBeOnTheScreen());
    expect(mockRequestPermissions).toHaveBeenCalledTimes(1);
  });

  it('tocar na linha também alterna, porque a chave do sistema é pequena', async () => {
    await show();

    await fireEvent.press(screen.getByText(timer));

    await waitFor(() => expect(screen.getByRole('switch', { name: timer })).toBeChecked());
  });

  it('desligar não pede permissão', async () => {
    mockApiGet.mockResolvedValue({ ...profile, dailyReminderEnabled: true });
    permission = { granted: true, canAskAgain: true };
    await show();

    await toggle(reminders, false);

    expect(mockRequestPermissions).not.toHaveBeenCalled();
    expect(mockDeliver).toHaveBeenCalledWith('user-1', 'update-study-profile', { dailyReminderEnabled: false });
  });

  it('avisa quando a escolha não pôde ser salva', async () => {
    permission = { granted: true, canAskAgain: true };
    mockDeliver.mockResolvedValueOnce('failed');
    await show();

    await toggle(reminders, true);

    expect(await screen.findByText(/Não foi possível salvar a escolha/)).toBeOnTheScreen();
    expect(screen.getByRole('switch', { name: reminders })).not.toBeChecked();
  });
});
