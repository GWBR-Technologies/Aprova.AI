import { fireEvent, render, screen } from '@testing-library/react-native';

import { HomeScreen } from './HomeScreen';

const mockNavigate = jest.fn();
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ navigate: mockNavigate, push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));
jest.mock('./Streak', () => ({ Streak: () => null }));

describe('HomeScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fora da prévia leva ao desempenho, sem nome nem números de exemplo', async () => {
    await render(<HomeScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Abrir desempenho' }));
    expect(mockPush).toHaveBeenCalledWith('/desempenho');
    expect(screen.queryByText(/Ana Souza/)).not.toBeOnTheScreen();
    expect(screen.queryByText(/\d+\s?XP|\d+ dias|\d{3,4} pontos/i)).not.toBeOnTheScreen();
  });

  it('leva à redação e ao perfil, que já funcionam', async () => {
    await render(<HomeScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Abrir redação' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Abrir perfil' }));

    expect(mockNavigate).toHaveBeenNthCalledWith(1, '/redacao');
    expect(mockNavigate).toHaveBeenNthCalledWith(2, '/perfil');
  });

  it('na prévia mostra o desenho com dados de exemplo', async () => {
    await render(<HomeScreen preview />);

    expect(screen.getByText('Ana Souza')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Abrir desempenho' })).not.toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /conquistas/i })).not.toBeOnTheScreen();
  });
});
