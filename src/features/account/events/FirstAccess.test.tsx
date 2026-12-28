import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react-native';

import { FirstAccess } from './FirstAccess';

const mockPush = jest.fn();
const mockProfile = jest.fn<Promise<{ targetExam: string | null }>, [string]>();
const mockOffered = jest.fn<Promise<boolean>, [string]>();
const mockMark = jest.fn(async (_userId: string) => undefined);

jest.mock('expo-router', () => {
  const router = { push: (path: string) => mockPush(path) };
  return { useRouter: () => router };
});
jest.mock('@/core/study/profile', () => {
  const { useQuery } = jest.requireActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
  return { useStudyProfile: (userId: string) => useQuery({ queryKey: ['profile', userId], queryFn: () => mockProfile(userId) }) };
});
jest.mock('@/core/storage/first-access', () => ({
  wasOnboardingOffered: (userId: string) => mockOffered(userId),
  markOnboardingOffered: (userId: string) => mockMark(userId),
}));

let client: QueryClient;

async function open() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <QueryClientProvider client={client}>
      <FirstAccess userId="u1" />
    </QueryClientProvider>,
  );
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 10)));
}

describe('FirstAccess', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProfile.mockResolvedValue({ targetExam: null });
    mockOffered.mockResolvedValue(false);
  });

  afterEach(async () => {
    await screen.unmount();
    client.clear();
  });

  it('leva a conta sem vestibular ao questionário uma vez', async () => {
    await open();

    expect(mockPush).toHaveBeenCalledWith('/onboarding');
    expect(mockMark).toHaveBeenCalledWith('u1');
  });

  it.each([
    ['com o vestibular já escolhido', () => mockProfile.mockResolvedValue({ targetExam: 'enem' })],
    ['se o questionário já foi oferecido neste aparelho', () => mockOffered.mockResolvedValue(true)],
    ['sem conseguir ler o perfil', () => mockProfile.mockRejectedValue(new Error('rede'))],
  ])('não abre %s', async (_case, arrange) => {
    arrange();

    await open();

    expect(mockPush).not.toHaveBeenCalled();
  });
});
