import type { EntitlementsView } from '@contracts/queries/get-entitlements.query';
import type { EssayView } from '@contracts/queries/get-essay.query';

import { deriveEssayScreenState, toEssayAccess } from './essay.mapper';

const asOf = '2026-10-31T12:00:00Z';

function entitlements(plan: 'FREE' | 'PREMIUM', used: number | null): EntitlementsView {
  return {
    plan,
    asOf,
    essayQuota: used === null ? null : { limit: 5, used, resetsAt: '2026-11-01T03:00:00Z' },
    subscription: null,
  };
}

describe('toEssayAccess', () => {
  it('FREE fica bloqueado', () => {
    expect(toEssayAccess(entitlements('FREE', null))).toEqual({ kind: 'locked', asOf });
  });

  it.each([
    [0, 5],
    [4, 1],
    [5, 0],
  ])('Premium com %i usos tem %i restantes', (used, remaining) => {
    const access = toEssayAccess(entitlements('PREMIUM', used));
    expect(access).toMatchObject({ kind: 'premium', quota: { limit: 5, used, remaining } });
  });

  it('nunca mostra restante negativo se o servidor informar uso acima do limite', () => {
    const access = toEssayAccess(entitlements('PREMIUM', 6));
    expect(access.kind === 'premium' && access.quota.remaining).toBe(0);
  });

  it('Premium sem cota informada é tratado como bloqueado', () => {
    expect(toEssayAccess(entitlements('PREMIUM', null)).kind).toBe('locked');
  });
});

describe('deriveEssayScreenState', () => {
  const result: EssayView['result'] = {
    rubric: { id: 'enem', version: 1 },
    total: 0,
    maxTotal: 1000,
    criteria: [],
    strongestCriterionId: null,
    weakestCriterionId: null,
    comments: [],
    zeroReason: 'TOO_SHORT',
  };
  const view = (status: EssayView['status'], code: NonNullable<EssayView['failure']>['code'] = 'PROCESSING_FAILED'): EssayView => ({
    essayId: 'e1',
    status,
    themeId: 't1',
    transcript: status === 'completed' ? 'texto lido' : null,
    result: status === 'completed' ? result : null,
    failure: status === 'failed' ? { code } : null,
    createdAt: '2026-10-31T11:00:00Z',
    asOf,
  });

  it.each([
    ['queued-locally', { kind: 'queued-locally', reason: 'waiting' }],
    ['sending', { kind: 'sending' }],
    ['received', { kind: 'received' }],
  ] as const)('outbox %s sem consulta', (state, expected) => {
    expect(
      deriveEssayScreenState({ outbox: { state, lastErrorCode: null }, view: undefined, pollingStopped: false }),
    ).toEqual(expected);
  });

  it.each([
    ['NETWORK', 'offline'],
    ['SERVICE_UNAVAILABLE', 'unavailable'],
    ['HTTP_503', 'unavailable'],
  ])('envio na fila depois de %s diz o motivo certo', (lastErrorCode, reason) => {
    expect(
      deriveEssayScreenState({ outbox: { state: 'queued-locally', lastErrorCode }, view: undefined, pollingStopped: false }),
    ).toEqual({ kind: 'queued-locally', reason });
  });

  it('404 transitório depois do 202 vira em processamento', () => {
    expect(
      deriveEssayScreenState({ outbox: { state: 'received', lastErrorCode: null }, view: null, pollingStopped: false }),
    ).toEqual({ kind: 'processing', stalled: false });
  });

  it('404 sem registro local significa que a redação não existe', () => {
    expect(deriveEssayScreenState({ outbox: null, view: null, pollingStopped: false })).toEqual({ kind: 'not-found' });
  });

  it('sem registro local e ainda carregando', () => {
    expect(deriveEssayScreenState({ outbox: null, view: undefined, pollingStopped: false })).toEqual({ kind: 'loading' });
  });

  it('a consulta prevalece sobre o outbox e indica quando a consulta periódica parou', () => {
    expect(
      deriveEssayScreenState({ outbox: { state: 'received', lastErrorCode: null }, view: view('processing'), pollingStopped: true }),
    ).toEqual({ kind: 'processing', stalled: true });
  });

  it('concluída devolve o resultado, a transcrição e o tema', () => {
    expect(deriveEssayScreenState({ outbox: null, view: view('completed'), pollingStopped: false })).toEqual({
      kind: 'completed',
      result,
      transcript: 'texto lido',
      themeId: 't1',
    });
  });

  it.each([
    ['PROCESSING_FAILED', 'CORRECTION_FAILED'],
    ['AI_REJECTED', 'CORRECTION_FAILED'],
    ['CONSENT_REVOKED', 'CONSENT_REVOKED'],
    ['IMAGE_UNREADABLE', 'IMAGE_UNREADABLE'],
    ['NO_ESSAY_TEXT', 'NO_ESSAY_TEXT'],
  ] as const)('falha da correção %s no servidor, com o tema para fotografar de novo', (code, reason) => {
    expect(deriveEssayScreenState({ outbox: null, view: view('failed', code), pollingStopped: false })).toEqual({
      kind: 'failed',
      reason,
      themeId: 't1',
    });
  });

  it.each([
    ['PREMIUM_REQUIRED', 'PREMIUM_REQUIRED'],
    ['ESSAY_QUOTA_EXCEEDED', 'ESSAY_QUOTA_EXCEEDED'],
    ['CONSENT_REQUIRED', 'CONSENT_REQUIRED'],
    ['PHOTO_MISSING', 'PHOTO_MISSING'],
    ['ESSAY_DAILY_LIMIT', 'ESSAY_DAILY_LIMIT'],
    ['HTTP_418', 'UNKNOWN'],
    [null, 'UNKNOWN'],
  ])('rejeição do outbox com código %s', (lastErrorCode, reason) => {
    expect(
      deriveEssayScreenState({ outbox: { state: 'failed', lastErrorCode }, view: undefined, pollingStopped: false }),
    ).toEqual({ kind: 'failed', reason, themeId: null });
  });
});
