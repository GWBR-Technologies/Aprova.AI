import { fireEvent, render, screen } from '@testing-library/react-native';

import { EssayListScreen } from './EssayListScreen';

const mockListOutbox = jest.fn<Promise<unknown[]>, [string]>();

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
    useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  };
});
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
jest.mock('@/core/outbox/instance', () => ({ listOutbox: (userId: string) => mockListOutbox(userId) }));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));
jest.mock('../queries/use-essay.query', () => ({ useEssayScreenState: () => ({ kind: 'queued-locally' }) }));

const props = { onNewEssay: jest.fn(), onOpenEssay: jest.fn(), onOpenResultPreview: jest.fn() };

describe('EssayListScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockListOutbox.mockResolvedValue([]);
  });

  it('sem redações mostra o estado vazio e nenhuma nota de exemplo', async () => {
    await render(<EssayListScreen {...props} />);

    expect(await screen.findByText('Nenhuma redação por aqui')).toBeOnTheScreen();
    expect(screen.queryByText('PRÉVIA COM DADOS DE EXEMPLO')).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Nova redação' }));
    expect(props.onNewEssay).toHaveBeenCalledTimes(1);
  });

  it('lista só as redações enviadas deste aparelho e abre a escolhida', async () => {
    mockListOutbox.mockResolvedValue([
      { commandId: 'c1', route: 'submit-essay', resourceId: 'essay-1', createdAt: Date.UTC(2026, 9, 30, 15) },
      { commandId: 'c2', route: 'outra-rota', resourceId: 'x', createdAt: Date.UTC(2026, 9, 30, 15) },
    ]);
    await render(<EssayListScreen {...props} />);

    const items = await screen.findAllByRole('button', { name: /^Redação de / });
    expect(items).toHaveLength(1);

    await fireEvent.press(items[0]);
    expect(props.onOpenEssay).toHaveBeenCalledWith('essay-1');
  });

  it('na prévia acrescenta a evolução rotulada como exemplo', async () => {
    await render(<EssayListScreen {...props} preview />);

    expect(await screen.findByText('PRÉVIA COM DADOS DE EXEMPLO')).toBeOnTheScreen();
  });
});
