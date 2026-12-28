import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';

import { AiConsentScreen } from './AiConsentScreen';

const mockApiGet = jest.fn();
const mockDeliver = jest.fn();
const mockPending = jest.fn();
const mockList = jest.fn();
const mockDiscard = jest.fn();
const mockHold = jest.fn();

let mockOnline = true;
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'u1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
jest.mock('@/core/outbox/commands', () => ({
  pendingPayloads: (...args: unknown[]) => mockPending(...args),
  deliverCommand: (...args: unknown[]) => mockDeliver(...args),
}));
jest.mock('@/core/outbox/instance', () => ({
  listOutbox: (userId: string) => mockList(userId),
  discardCommand: async (id: string) => mockDiscard(id),
  holdCommands: async (...args: unknown[]) => mockHold(...args),
}));

const view = (granted: boolean) => ({
  consents: [
    {
      purpose: 'essay_ai',
      requiredVersion: 'provisorio-1',
      granted,
      recorded: granted ? { version: 'provisorio-1', granted: true, at: '2026-12-20T15:00:00Z' } : null,
    },
  ],
  asOf: '',
});

beforeEach(() => {
  jest.clearAllMocks();
  mockOnline = true;
  mockApiGet.mockResolvedValue(view(true));
  mockPending.mockResolvedValue([]);
  mockList.mockResolvedValue([]);
  mockDeliver.mockResolvedValue('received');
});

afterEach(() => {
  jest.restoreAllMocks();
});

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

async function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  await render(
    <QueryClientProvider client={client}>
      <AiConsentScreen onClose={jest.fn()} />
    </QueryClientProvider>,
  );
  await settle();
}

async function revokeAndConfirm() {
  let buttons: AlertButton[] = [];
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, options) => {
    buttons = options ?? [];
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Revogar autorização' }));
  await act(async () => buttons.find((button) => button.text === 'Revogar')?.onPress?.());
  await settle();
}

describe('AiConsentScreen', () => {
  it('mostra o aceite em vigor e o que revogar faz', async () => {
    await open();

    expect(screen.getByText('Autorizado em 20/12')).toBeOnTheScreen();
    expect(screen.getByText(/novas redações ficam bloqueadas até um novo aceite, e as que aguardam correção são interrompidas/)).toBeOnTheScreen();
    expect(screen.queryByText(/apag|exclu/i)).not.toBeOnTheScreen();
  });

  it('sem conexão, não mostra a situação nem o botão de revogar', async () => {
    mockOnline = false;
    await open();

    expect(screen.getByText('A autorização de uso de IA aparece com internet.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Revogar autorização' })).not.toBeOnTheScreen();
  });

  it('pede confirmação antes de revogar', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await open();

    await fireEvent.press(screen.getByRole('button', { name: 'Revogar autorização' }));

    expect(alert).toHaveBeenCalledTimes(1);
    expect(mockDeliver).not.toHaveBeenCalled();
  });

  it('revoga, descarta o aceite na fila, para as redações antes de revogar e depois as descarta', async () => {
    mockList.mockResolvedValue([
      { commandId: 'a1', route: 'record-consent', state: 'queued-locally' },
      { commandId: 'e1', route: 'submit-essay', state: 'queued-locally' },
      { commandId: 'e2', route: 'submit-essay', state: 'received' },
    ]);
    await open();

    await revokeAndConfirm();

    expect(mockDiscard.mock.calls).toEqual([['a1'], ['e1']]);
    expect(mockHold).toHaveBeenCalledWith('u1', 'submit-essay', 'CONSENT_REQUIRED');
    expect(mockHold.mock.invocationCallOrder[0]).toBeLessThan(mockDeliver.mock.invocationCallOrder[0]);
    expect(mockDeliver.mock.invocationCallOrder[0]).toBeLessThan(mockDiscard.mock.invocationCallOrder[1]);
    expect(mockDeliver).toHaveBeenCalledWith('u1', 'record-consent', {
      purpose: 'essay_ai',
      version: 'provisorio-1',
      granted: false,
    });
    expect(screen.getByText('Autorização revogada.')).toBeOnTheScreen();
    expect(screen.getByText('Não autorizado')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Revogar autorização' })).not.toBeOnTheScreen();
  });

  it('sem conexão, diz que a revogação está guardada', async () => {
    mockDeliver.mockResolvedValue('queued');
    await open();

    await revokeAndConfirm();

    expect(screen.getByText(/será registrada quando houver conexão/)).toBeOnTheScreen();
    expect(screen.getByText('Não autorizado')).toBeOnTheScreen();
  });

  it('recusa do servidor mantém o aceite e os envios, e avisa', async () => {
    mockList.mockResolvedValue([{ commandId: 'e1', route: 'submit-essay', state: 'failed' }]);
    mockDeliver.mockResolvedValue('failed');
    await open();

    await revokeAndConfirm();

    expect(screen.getByText('Não foi possível revogar a autorização. Tente de novo.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Revogar autorização' })).toBeOnTheScreen();
    expect(mockDiscard).not.toHaveBeenCalled();
  });

  it('oferece nova tentativa quando a situação não carrega', async () => {
    mockApiGet.mockRejectedValueOnce(new Error('rede'));
    await open();

    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));
    await settle();

    expect(screen.getByText('Autorizado em 20/12')).toBeOnTheScreen();
  });
});
