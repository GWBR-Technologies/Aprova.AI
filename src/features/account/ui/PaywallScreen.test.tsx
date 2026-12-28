import { fireEvent, render, screen } from '@testing-library/react-native';

import { PaywallScreen } from './PaywallScreen';

const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: mockBack, replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));

describe('PaywallScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('mostra o preço mensal e mantém a assinatura desativada com o motivo', async () => {
    await render(<PaywallScreen />);

    expect(screen.getByText('R$ 39,99/mês')).toBeOnTheScreen();
    expect(screen.getByText('Renova automaticamente todo mês, até você cancelar.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Assinar agora' })).toBeDisabled();
    expect(screen.getByText('A assinatura ainda não está disponível.')).toBeOnTheScreen();
  });

  it('no anual destaca o total do ano, com o equivalente por mês e o desconto', async () => {
    await render(<PaywallScreen />);

    expect(screen.getByText('-15%')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: /^Anual/ }));

    expect(screen.getByText('R$ 407,90/ano')).toBeOnTheScreen();
    expect(screen.getByText('Equivale a R$ 33,99 por mês: economia de R$ 71,98 por ano.')).toBeOnTheScreen();
    expect(screen.getByText('Renova automaticamente todo ano, até você cancelar.')).toBeOnTheScreen();
    expect(screen.queryByText('R$ 39,99/mês')).not.toBeOnTheScreen();
  });

  it('lista só o que o Premium entrega hoje', async () => {
    await render(<PaywallScreen />);

    expect(screen.getByText(/^5 correções por mês em temas do Enem/)).toBeOnTheScreen();
    expect(screen.getByText('Evolução das notas')).toBeOnTheScreen();
    expect(screen.queryByText(/ilimitad|anúncio|\bXP\b|sequência|badge|trilha|revisão humana|corretor/i)).not.toBeOnTheScreen();
  });

  it('fecha voltando para a tela anterior', async () => {
    await render(<PaywallScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Fechar' }));

    expect(mockBack).toHaveBeenCalled();
  });
});
