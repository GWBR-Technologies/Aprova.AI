import { render, screen } from '@testing-library/react-native';

import { PaywallScreen } from './PaywallScreen';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));

describe('PaywallScreen', () => {
  it('mantém a assinatura desativada com o motivo e não promete redações ilimitadas', async () => {
    await render(<PaywallScreen />);

    expect(screen.getByRole('button', { name: 'Assinar agora' })).toBeDisabled();
    expect(screen.getByText('A assinatura ainda não está disponível.')).toBeOnTheScreen();
    expect(screen.queryByText(/ilimitadas/i)).not.toBeOnTheScreen();
  });

  it('informa o limite de correções do Premium', async () => {
    await render(<PaywallScreen />);

    expect(screen.getByText(/^5 correções por mês/)).toBeOnTheScreen();
  });
});
