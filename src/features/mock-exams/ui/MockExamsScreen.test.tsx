import { fireEvent, render, screen } from '@testing-library/react-native';

import { MockExamsScreen } from './MockExamsScreen';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));

describe('MockExamsScreen', () => {
  it('fora da prévia avisa que não há simulados e não mostra provas', async () => {
    await render(<MockExamsScreen />);

    expect(screen.getByText('Simulados indisponíveis')).toBeOnTheScreen();
    expect(screen.queryByText(/Enem 20\d\d/)).not.toBeOnTheScreen();
  });

  it('na prévia lista as provas de exemplo', async () => {
    await render(<MockExamsScreen preview />);

    expect(screen.getByText('Enem 2023 · 1º dia')).toBeOnTheScreen();
  });

  it('pergunta a língua estrangeira antes de começar a prova que tem inglês e espanhol', async () => {
    mockPush.mockClear();
    await render(<MockExamsScreen preview />);
    const [semLingua, comLingua] = screen.getAllByRole('button', { name: 'Iniciar simulado' });

    await fireEvent.press(comLingua);
    expect(screen.getByText('Qual língua estrangeira você vai fazer?')).toBeOnTheScreen();
    expect(mockPush).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Espanhol' }));
    expect(mockPush).toHaveBeenCalledWith('/questao');

    mockPush.mockClear();
    await fireEvent.press(semLingua);
    expect(mockPush).toHaveBeenCalledWith('/questao');
  });
});
