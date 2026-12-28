import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { EssayListItem, EssayListView } from '@contracts/queries/get-essay-list.query';

import { EssayListScreen } from './EssayListScreen';

const mockListOutbox = jest.fn<Promise<unknown[]>, [string]>();
const mockApiGet = jest.fn<Promise<unknown>, [string]>();

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
    useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  };
});
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
jest.mock('@/core/outbox/instance', () => ({ listOutbox: (userId: string) => mockListOutbox(userId) }));
let mockOnline = true;
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));
jest.mock('../queries/use-essay.query', () => ({ useEssayScreenState: () => ({ kind: 'queued-locally', reason: 'offline' }) }));

const props = { onNewEssay: jest.fn(), onOpenEssay: jest.fn(), onOpenResultPreview: jest.fn() };

const sent = (essayId: string, createdAt: string, status: EssayListItem['status'] = 'completed'): EssayListItem => ({
  essayId,
  status,
  failure: status === 'failed' ? { code: 'PROCESSING_FAILED' } : null,
  createdAt,
});
const page = (items: EssayListItem[], nextBefore: string | null = null): EssayListView => ({
  items,
  nextBefore,
  asOf: '2026-10-31T12:00:00Z',
});
const local = (essayId: string, createdAt: number) => ({ commandId: essayId, route: 'submit-essay', resourceId: essayId, createdAt, body: null, state: 'queued-locally' });

let client: QueryClient;

async function renderList(preview = false) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <EssayListScreen {...props} preview={preview} />
    </QueryClientProvider>,
  );
}

describe('EssayListScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOnline = true;
    mockListOutbox.mockResolvedValue([]);
    mockApiGet.mockResolvedValue(page([]));
  });

  afterEach(() => client.clear());

  it('sem redações mostra o estado vazio e nenhuma nota de exemplo', async () => {
    await renderList();

    expect(await screen.findByText('Nenhuma redação por aqui')).toBeOnTheScreen();
    expect(screen.queryByText('PRÉVIA COM DADOS DE EXEMPLO')).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Nova redação' }));
    expect(props.onNewEssay).toHaveBeenCalledTimes(1);
  });

  it('sem conexão, mostra só o que ainda está na fila, sem histórico nem redação nova', async () => {
    mockOnline = false;
    mockListOutbox.mockResolvedValue([
      local('essay-3', Date.UTC(2026, 9, 30, 15)),
      { ...local('essay-4', Date.UTC(2026, 9, 29, 15)), state: 'received' },
    ]);
    await renderList();

    expect(await screen.findAllByRole('button', { name: /^Redação de / })).toHaveLength(1);
    expect(screen.getByRole('button', { name: /^Redação de 30\/10/ })).toBeOnTheScreen();
    expect(screen.getByText(/precisam de internet. O que está na fila aparece aqui/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Nova redação' })).not.toBeOnTheScreen();
  });

  it('sem conexão e sem fila, não afirma que não há redações', async () => {
    mockOnline = false;
    await renderList();

    expect(await screen.findByText(/precisam de internet/)).toBeOnTheScreen();
    expect(screen.queryByText('Nenhuma redação por aqui')).not.toBeOnTheScreen();
  });

  it('junta o histórico do servidor com o que ainda está no aparelho, sem repetir', async () => {
    mockApiGet.mockResolvedValue(page([sent('essay-1', '2026-10-20T15:00:00Z'), sent('essay-2', '2026-10-10T15:00:00Z', 'failed')]));
    mockListOutbox.mockResolvedValue([
      local('essay-3', Date.UTC(2026, 9, 30, 15)),
      local('essay-1', Date.UTC(2026, 9, 20, 15)),
      { commandId: 'c9', route: 'save-study-schedule', resourceId: null, createdAt: 0 },
    ]);
    await renderList();

    const items = await screen.findAllByRole('button', { name: /^Redação de / });
    expect(items.map((item) => item.props.accessibilityLabel)).toEqual([
      'Redação de 30/10. Sem conexão no momento. Enviaremos assim que houver internet.',
      'Redação de 20/10. Correção concluída.',
      'Redação de 10/10. Não conseguimos corrigir sua redação. Você pode enviar de novo.',
    ]);

    await fireEvent.press(items[1]);
    expect(props.onOpenEssay).toHaveBeenCalledWith('essay-1');
  });

  it('busca as redações mais antigas a partir do cursor do servidor', async () => {
    mockApiGet.mockImplementation(async (path) =>
      path === '/v1/me/essays'
        ? page([sent('essay-1', '2026-10-20T15:00:00Z')], '2026-10-20T15:00:00Z')
        : page([sent('essay-2', '2026-09-20T15:00:00Z')]),
    );
    await renderList();

    await fireEvent.press(await screen.findByRole('button', { name: 'Ver mais antigas' }));

    expect(await screen.findByRole('button', { name: /^Redação de 20\/09/ })).toBeOnTheScreen();
    expect(mockApiGet).toHaveBeenCalledWith('/v1/me/essays?before=2026-10-20T15%3A00%3A00Z');
    expect(screen.queryByRole('button', { name: 'Ver mais antigas' })).not.toBeOnTheScreen();
  });

  it('sem resposta do servidor mostra o que há no aparelho e não afirma que não há redações', async () => {
    mockApiGet.mockRejectedValue(new Error('rede'));
    await renderList();

    expect(await screen.findByText('Mostrando só as redações deste aparelho.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeOnTheScreen();
    expect(screen.queryByText('Nenhuma redação por aqui')).not.toBeOnTheScreen();
  });

  it('na prévia acrescenta a evolução rotulada como exemplo', async () => {
    await renderList(true);

    expect(await screen.findByText('PRÉVIA COM DADOS DE EXEMPLO')).toBeOnTheScreen();
  });
});
