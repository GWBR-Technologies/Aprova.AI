import { fireEvent, render, screen } from '@testing-library/react-native';

import { DeleteAccountScreen } from './DeleteAccountScreen';

jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));

const deleteButton = () => screen.getByRole('button', { name: 'Excluir minha conta' });
const understand = () => fireEvent(screen.getByLabelText('Entendi que não é possível desfazer'), 'valueChange', true);

describe('DeleteAccountScreen', () => {
  it('diz o que se perde, o que acontece com a assinatura e o que fica por um tempo', async () => {
    await render(<DeleteAccountScreen onClose={jest.fn()} />);

    expect(screen.getByText('• Suas redações, com as transcrições e as notas')).toBeOnTheScreen();
    expect(screen.getByText(/a cobrança continua até você cancelá-la na loja/)).toBeOnTheScreen();
    expect(screen.getByText(/cerca de 3 meses/)).toBeOnTheScreen();
  });

  it('sem a exclusão no servidor, não deixa excluir e diz por quê', async () => {
    await render(<DeleteAccountScreen onClose={jest.fn()} />);
    await understand();

    expect(deleteButton()).toBeDisabled();
    expect(screen.getByText('A exclusão ainda não está disponível nesta versão do app.')).toBeOnTheScreen();
  });

  it('só exclui depois de o aluno confirmar que entendeu', async () => {
    const onConfirm = jest.fn();
    await render(<DeleteAccountScreen onClose={jest.fn()} onConfirm={onConfirm} />);

    expect(deleteButton()).toBeDisabled();
    await understand();
    await fireEvent.press(deleteButton());

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('manter a conta fecha a tela', async () => {
    const onClose = jest.fn();
    await render(<DeleteAccountScreen onClose={onClose} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Manter minha conta' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
