import { render, screen } from '@testing-library/react-native';

import { StudyScreen } from './StudyScreen';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));

describe('StudyScreen', () => {
  it('fora da prévia avisa que não há questões e não mostra desempenho', async () => {
    await render(<StudyScreen />);

    expect(screen.getByText('Questões indisponíveis')).toBeOnTheScreen();
    expect(screen.queryByText(/de acerto|respondidas/)).not.toBeOnTheScreen();
  });

  it('na prévia mostra os temas de exemplo', async () => {
    await render(<StudyScreen preview />);

    expect(screen.getByRole('button', { name: 'Funções' })).toBeOnTheScreen();
  });
});
