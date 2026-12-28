import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Delivery } from '@/core/outbox/commands';

import { FeedbackScreen } from './FeedbackScreen';

const mockSubmit = jest.fn<Promise<Delivery>, [string, unknown]>();
let mockOnline = true;

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'u1' }) }));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));
jest.mock('../commands/submit-feedback.command', () => ({
  submitFeedback: (userId: string, draft: unknown) => mockSubmit(userId, draft),
}));

const question = { questionId: 'q-1', answerKeyVersion: 1, selectedOption: 'A' as const };
const send = () => fireEvent.press(screen.getByRole('button', { name: 'Enviar' }));

describe('FeedbackScreen', () => {
  beforeEach(() => {
    mockOnline = true;
    mockSubmit.mockReset();
    mockSubmit.mockResolvedValue('received');
  });

  it('pede o motivo e envia sem exigir texto', async () => {
    await render(<FeedbackScreen screen="practice" question={question} onClose={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();

    await fireEvent.press(screen.getByRole('radio', { name: 'O gabarito está errado' }));
    await send();

    expect(mockSubmit).toHaveBeenCalledWith('u1', { reason: 'answer_key', message: '', question, screen: 'practice' });
    expect(await screen.findByText('Recebemos o seu relato. Obrigado por ajudar.')).toBeOnTheScreen();
  });

  it('"outro problema" exige a descrição', async () => {
    await render(<FeedbackScreen screen="review" question={question} onClose={jest.fn()} />);

    await fireEvent.press(screen.getByRole('radio', { name: 'Outro problema' }));
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    expect(screen.getByText('Descreva o que aconteceu.', { exact: true })).toBeOnTheScreen();
  });

  it('o relato geral não pergunta o motivo, exige o texto e fecha depois', async () => {
    const onClose = jest.fn();
    await render(<FeedbackScreen screen="settings" question={null} onClose={onClose} />);
    expect(screen.queryByRole('radio')).not.toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Descreva o que aconteceu'), 'A tela fechou.');
    await send();
    await fireEvent.press(await screen.findByRole('button', { name: 'Concluir' }));

    expect(mockSubmit).toHaveBeenCalledWith('u1', expect.objectContaining({ reason: 'other', message: 'A tela fechou.' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('sem conexão, diz que o relato espera no aparelho', async () => {
    mockOnline = false;
    mockSubmit.mockResolvedValue('queued');
    await render(<FeedbackScreen screen="practice" question={question} onClose={jest.fn()} />);

    await fireEvent.press(screen.getByRole('radio', { name: 'Problema na imagem' }));
    await send();

    expect(await screen.findByText('Seu relato ficou guardado no aparelho e será enviado quando houver conexão.')).toBeOnTheScreen();
    expect(screen.queryByText(/Recebemos/)).not.toBeOnTheScreen();
  });

  it('recusado, mostra o erro e mantém o que foi escrito', async () => {
    mockSubmit.mockResolvedValue('failed');
    await render(<FeedbackScreen screen="settings" question={null} onClose={jest.fn()} />);

    await fireEvent.changeText(screen.getByLabelText('Descreva o que aconteceu'), 'Sugestão.');
    await send();

    expect(await screen.findByText('Não foi possível enviar este relato. Tente de novo.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Descreva o que aconteceu').props.value).toBe('Sugestão.');
  });
});
