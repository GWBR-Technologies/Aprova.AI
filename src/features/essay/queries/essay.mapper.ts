import type { ErrorCode } from '@contracts/api-error';
import type { EntitlementsView } from '@contracts/queries/get-entitlements.query';
import type { EssayView } from '@contracts/queries/get-essay.query';

import type { OutboxState } from '@/core/outbox/outbox';

export type EssayQuotaModel = {
  limit: number;
  used: number;
  remaining: number;
  resetsAt: string;
};

export type EssayAccess =
  | { kind: 'premium'; quota: EssayQuotaModel; asOf: string }
  | { kind: 'locked'; asOf: string };

/** Plano e cota vêm do servidor; o app nunca conta localmente (§1.6). */
export function toEssayAccess(view: EntitlementsView): EssayAccess {
  if (view.plan !== 'PREMIUM' || view.essayQuota === null) {
    return { kind: 'locked', asOf: view.asOf };
  }
  const { limit, used, resetsAt } = view.essayQuota;
  return {
    kind: 'premium',
    asOf: view.asOf,
    quota: { limit, used, remaining: Math.max(0, limit - used), resetsAt },
  };
}

/** Motivos que o próprio app dá quando desiste de enviar (ver `core/outbox/essay-submission`). */
const LOCAL_CODES = ['PHOTO_MISSING', 'ESSAY_DAILY_LIMIT', 'ESSAY_FAILED_LIMIT'] as const;
/** Falhas da correção que têm explicação própria; as demais viram `CORRECTION_FAILED`. */
const EXPLAINED_FAILURES = ['IMAGE_UNREADABLE', 'NO_ESSAY_TEXT', 'CONSENT_REVOKED'] as const;

export type EssayFailureReason =
  | ErrorCode
  | (typeof LOCAL_CODES)[number]
  | (typeof EXPLAINED_FAILURES)[number]
  | 'CORRECTION_FAILED'
  | 'UNKNOWN';

/** Por que o envio ainda está na fila: nunca tentou, sem rede, ou o serviço recusou por ora. */
export type QueueReason = 'waiting' | 'offline' | 'unavailable';

/** Estado único de tela, combinando outbox e consulta (§6.5 do guia). */
export type EssayScreenState =
  | { kind: 'loading' }
  | { kind: 'not-found' }
  | { kind: 'queued-locally'; reason: QueueReason }
  | { kind: 'sending' }
  | { kind: 'received' }
  | { kind: 'processing'; stalled: boolean }
  | { kind: 'completed'; result: EssayView['result']; transcript: string | null; themeId: string | null }
  | { kind: 'failed'; reason: EssayFailureReason; themeId: string | null };

const KNOWN_CODES: readonly ErrorCode[] = [
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'PREMIUM_REQUIRED',
  'CONSENT_REQUIRED',
  'ESSAY_QUOTA_EXCEEDED',
  'ESSAY_PAGES_MISSING',
  'NOT_FOUND',
  'COMMAND_ID_CONFLICT',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  'SERVICE_UNAVAILABLE',
];

function toReason(code: string | null): EssayFailureReason {
  return [...KNOWN_CODES, ...LOCAL_CODES].find((known) => known === code) ?? 'UNKNOWN';
}

const toQueueReason = (code: string | null): QueueReason =>
  code === null ? 'waiting' : code === 'NETWORK' ? 'offline' : 'unavailable';

export type EssayStateInput = {
  /** Linha do outbox para este recurso, quando existe neste aparelho. */
  outbox: { state: OutboxState; lastErrorCode: string | null } | null;
  /** `undefined` carregando; `null` é o 404 transitório da projeção ainda não aplicada. */
  view: EssayView | null | undefined;
  /** A consulta periódica parou depois de 5 minutos sem conclusão. */
  pollingStopped: boolean;
};

export function deriveEssayScreenState({ outbox, view, pollingStopped }: EssayStateInput): EssayScreenState {
  if (view?.status === 'completed') {
    return { kind: 'completed', result: view.result, transcript: view.transcript, themeId: view.themeId };
  }
  if (view?.status === 'failed') {
    const reason = EXPLAINED_FAILURES.find((code) => code === view.failure?.code) ?? 'CORRECTION_FAILED';
    return { kind: 'failed', reason, themeId: view.themeId };
  }
  if (view?.status === 'processing') return { kind: 'processing', stalled: pollingStopped };

  if (outbox) {
    switch (outbox.state) {
      case 'failed':
        return { kind: 'failed', reason: toReason(outbox.lastErrorCode), themeId: null };
      case 'queued-locally':
        return { kind: 'queued-locally', reason: toQueueReason(outbox.lastErrorCode) };
      case 'sending':
        return { kind: 'sending' };
      case 'received':
        // 404 transitório: a projeção é assíncrona, então é "em processamento" e não "inexistente".
        return view === null ? { kind: 'processing', stalled: pollingStopped } : { kind: 'received' };
    }
  }

  // Sem registro local (por exemplo, enviada de outro aparelho), 404 significa que não existe.
  return view === null ? { kind: 'not-found' } : { kind: 'loading' };
}
