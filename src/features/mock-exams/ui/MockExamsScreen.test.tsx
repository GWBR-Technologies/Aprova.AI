import { render, screen } from '@testing-library/react-native';

import { MockExamsScreen } from './MockExamsScreen';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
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
});
