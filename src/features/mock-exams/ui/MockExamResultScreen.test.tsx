import { render, screen } from '@testing-library/react-native';

import { resultadoSimulado, type ResultadoSimulado } from '@/mocks/simulados';

import { MockExamResultScreen } from './MockExamResultScreen';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));

const original = { ...resultadoSimulado };
const exemplo = resultadoSimulado as ResultadoSimulado;

afterEach(() => Object.assign(exemplo, original));

describe('MockExamResultScreen', () => {
  it('mostra acertos, sem nota estimada nem variação', async () => {
    await render(<MockExamResultScreen />);

    expect(screen.getByText('65/90')).toBeOnTheScreen();
    expect(screen.getByText('questões corretas')).toBeOnTheScreen();
    expect(screen.getByLabelText('Linguagens: 31 de 45, 69%')).toBeOnTheScreen();
    expect(screen.queryByText(/pontos estimados|vs\. anterior/)).not.toBeOnTheScreen();
  });

  it('sem tema nas questões, não indica onde focar', async () => {
    exemplo.focar = null;
    await render(<MockExamResultScreen />);

    expect(screen.queryByText('Onde focar')).not.toBeOnTheScreen();
  });
});
