import { fireEvent, render, screen } from '@testing-library/react-native';

import { HomeScreen } from './HomeScreen';

const mockNavigate = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ navigate: mockNavigate, push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));

describe('HomeScreen', () => {
  beforeEach(() => mockNavigate.mockClear());

  it('fora da prévia mostra o estado vazio, sem nome nem números de exemplo', async () => {
    await render(<HomeScreen />);

    expect(screen.getByText('Sem dados de estudo')).toBeOnTheScreen();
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
    expect(screen.queryByText('Sem dados de estudo')).not.toBeOnTheScreen();
  });
});
