import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { TopicListView } from '@contracts/queries/get-topic-list.query';

import { StudyScreen } from './StudyScreen';

const mockPush = jest.fn();
const mockApiGet = jest.fn<Promise<unknown>, [string]>();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'user-1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
jest.mock('@/core/study/profile', () => ({ useStudyProfile: () => ({ data: undefined }) }));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));

const topics = (items: TopicListView['items']): TopicListView => ({ items, asOf: '2030-11-01T12:00:00Z' });

let client: QueryClient;

async function renderScreen(preview = false) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <StudyScreen preview={preview} />
    </QueryClientProvider>,
  );
}

describe('StudyScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockApiGet.mockResolvedValue(topics([]));
  });

  afterEach(() => client.clear());

  it('começa o treino com o vestibular e a área escolhidos', async () => {
    await renderScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Começar o treino' }));
    expect(mockPush).toHaveBeenLastCalledWith('/treino?exam=enem');

    await fireEvent.press(screen.getByRole('tab', { name: 'Fuvest' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Natureza' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Começar o treino' }));

    expect(mockPush).toHaveBeenLastCalledWith('/treino?exam=fuvest&area=natureza');
    expect(mockApiGet).toHaveBeenCalledWith('/v1/topics?exam=fuvest');
    expect(await screen.findByText('Ainda não há questões separadas por tema neste vestibular.')).toBeOnTheScreen();
  });

  it('lista os temas que o servidor informa, sem desempenho inventado', async () => {
    mockApiGet.mockResolvedValue(topics([{ topicId: 'topic-1', subject: 'Matemática', name: 'Frações' }]));
    await renderScreen();

    await fireEvent.press(await screen.findByRole('button', { name: 'Frações, Matemática' }));

    expect(mockPush).toHaveBeenCalledWith('/treino?exam=enem&topicId=topic-1');
    expect(screen.queryByText(/de acerto|respondidas|exemplo/)).not.toBeOnTheScreen();
  });

  it('sem conteúdo publicado diz isso, e as telas de exemplo só aparecem na prévia', async () => {
    await renderScreen();
    expect(await screen.findByText('Ainda não há questões separadas por tema neste vestibular.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Revisão (exemplo)' })).not.toBeOnTheScreen();
    await screen.unmount();
    client.clear();

    await renderScreen(true);
    expect(screen.getByRole('button', { name: 'Revisão (exemplo)' })).toBeOnTheScreen();
  });
});
