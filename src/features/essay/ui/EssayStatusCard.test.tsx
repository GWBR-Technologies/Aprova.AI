import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import type { EssayScreenState } from '../queries/essay.mapper';
import { EssayStatusCard } from './EssayStatusCard';

async function renderCard(state: EssayScreenState, quota: { limit: number; resetsAt: string } | null = null) {
  const onReview = jest.fn();
  const onRetake = jest.fn();
  const onDiscard = jest.fn();
  await render(<EssayStatusCard state={state} quota={quota} onReview={onReview} onRetake={onRetake} onDiscard={onDiscard} />);
  return { onReview, onRetake, onDiscard };
}

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('EssayStatusCard', () => {
  it('só confirma o recebimento no estado received e o anuncia a leitores de tela', async () => {
    await renderCard({ kind: 'received' });
    expect(screen.getByText('Redação recebida com sucesso!')).toBeOnTheScreen();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Redação recebida com sucesso!');
  });

  it.each<[EssayScreenState, string]>([
    [{ kind: 'queued-locally', reason: 'waiting' }, 'Guardada neste aparelho. Aguardando o envio.'],
    [{ kind: 'queued-locally', reason: 'offline' }, 'Sem conexão no momento. Enviaremos assim que houver internet.'],
    [
      { kind: 'queued-locally', reason: 'unavailable' },
      'O envio está indisponível no momento. Suas fotos ficam neste aparelho e vamos tentar de novo.',
    ],
    [{ kind: 'sending' }, 'Enviando…'],
    [{ kind: 'processing', stalled: false }, 'Estamos corrigindo sua redação. Avisaremos quando terminar.'],
    [{ kind: 'processing', stalled: true }, 'Ainda estamos processando. Avisaremos quando terminar.'],
  ])('estado %j comunica texto próprio sem confirmar recebimento', async (state, text) => {
    await renderCard(state);
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(screen.queryByText('Redação recebida com sucesso!')).not.toBeOnTheScreen();
  });

  it('não repete o anúncio quando o mesmo estado é renderizado de novo', async () => {
    const card = (
      <EssayStatusCard state={{ kind: 'received' }} quota={null} onReview={jest.fn()} onRetake={jest.fn()} onDiscard={jest.fn()} />
    );
    const { rerender } = await render(card);
    await rerender(card);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
  });

  it('envio na fila pode ser cancelado', async () => {
    const { onDiscard } = await renderCard({ kind: 'queued-locally', reason: 'unavailable' });
    await fireEvent.press(screen.getByRole('button', { name: 'Cancelar envio' }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  const failed = (reason: Extract<EssayScreenState, { kind: 'failed' }>['reason']): EssayScreenState => ({
    kind: 'failed',
    reason,
    themeId: null,
  });

  it('cota esgotada informa quando renova e mantém as fotos para rever', async () => {
    await renderCard(failed('ESSAY_QUOTA_EXCEEDED'), { limit: 5, resetsAt: '2026-11-01T03:00:00Z' });
    expect(screen.getByText('Você usou as 5 correções deste mês. Renova em 01/11.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Revisar e reenviar' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Descartar' })).toBeOnTheScreen();
  });

  it('sem o aceite, oferece autorizar e reenviar', async () => {
    const { onReview } = await renderCard(failed('CONSENT_REQUIRED'));
    await fireEvent.press(screen.getByRole('button', { name: 'Autorizar e reenviar' }));
    expect(onReview).toHaveBeenCalledTimes(1);
  });

  it('folha ilegível pede outra foto', async () => {
    const { onRetake, onReview, onDiscard } = await renderCard(failed('IMAGE_UNREADABLE'));
    expect(screen.getByText('Não conseguimos ler a folha. Fotografe de novo, com boa luz.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Fotografar de novo' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Descartar' }));
    expect(onRetake).toHaveBeenCalledTimes(1);
    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(onReview).not.toHaveBeenCalled();
  });

  it('instabilidade não oferece reenvio, que é automático', async () => {
    await renderCard(failed('SERVICE_UNAVAILABLE'));
    expect(screen.queryByRole('button', { name: 'Revisar e reenviar' })).not.toBeOnTheScreen();
  });

  it('nunca mostra identificadores nem código técnico na falha', async () => {
    await renderCard(failed('UNKNOWN'));
    expect(screen.queryByText(/HTTP_|NETWORK|UNKNOWN/)).not.toBeOnTheScreen();
  });

  it('concluída avisa que o resultado ainda não é exibido, sem inventar nota', async () => {
    await renderCard({ kind: 'completed', result: { qualquer: 'coisa' } as unknown as Record<string, unknown>, asOf: '2026-10-31T12:00:00Z' });
    expect(screen.getByText('Correção concluída.')).toBeOnTheScreen();
    expect(screen.getByText(/ainda não exibe o resultado/)).toBeOnTheScreen();
    expect(screen.queryByText(/qualquer/)).not.toBeOnTheScreen();
  });
});
