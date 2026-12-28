import { failureCopy, stateMessage } from './essay-messages';

describe('failureCopy', () => {
  it('informa o limite e a renovação da cota no fuso de Brasília', () => {
    expect(failureCopy('ESSAY_QUOTA_EXCEEDED', 5, '2026-11-01T03:00:00Z')).toEqual({
      message: 'Você usou as 5 correções deste mês. Renova em 01/11.',
      action: 'review',
    });
  });

  it('não inventa a data de renovação quando o servidor ainda não a informou', () => {
    expect(failureCopy('ESSAY_QUOTA_EXCEEDED', null, null).message).toBe('Você usou as correções deste mês.');
  });

  it.each([
    ['PREMIUM_REQUIRED', 'review'],
    ['VALIDATION_FAILED', 'review'],
    ['ESSAY_DAILY_LIMIT', 'review'],
    ['ESSAY_FAILED_LIMIT', 'review'],
    ['COMMAND_ID_CONFLICT', 'review'],
    ['UNKNOWN', 'review'],
    ['CONSENT_REQUIRED', 'consent'],
    ['PHOTO_MISSING', 'retake'],
    ['IMAGE_UNREADABLE', 'retake'],
    ['NO_ESSAY_TEXT', 'retake'],
    ['CONSENT_REVOKED', 'retake'],
    ['CORRECTION_FAILED', 'retake'],
    ['UNAUTHENTICATED', null],
    ['ACCOUNT_DELETING', null],
    ['RATE_LIMITED', null],
    ['SERVICE_UNAVAILABLE', null],
    ['INTERNAL_ERROR', null],
  ] as const)('%s leva à ação %s', (reason, action) => {
    expect(failureCopy(reason, null, null).action).toBe(action);
  });

  it('o teto mensal de envios diz quando reinicia', () => {
    expect(failureCopy('ESSAY_FAILED_LIMIT', 5, '2026-11-01T03:00:00Z').message).toContain('Renova em 01/11.');
  });
});

describe('stateMessage', () => {
  it('a confirmação de recebimento só existe no estado received', () => {
    expect(stateMessage({ kind: 'received' })).toBe('Redação recebida com sucesso!');
    expect(stateMessage({ kind: 'sending' })).not.toContain('recebida');
    expect(stateMessage({ kind: 'queued-locally', reason: 'waiting' })).not.toContain('recebida');
  });

  it('diferencia processamento normal de consulta parada', () => {
    expect(stateMessage({ kind: 'processing', stalled: false })).toContain('Estamos corrigindo');
    expect(stateMessage({ kind: 'processing', stalled: true })).toContain('Ainda estamos processando');
  });
});
