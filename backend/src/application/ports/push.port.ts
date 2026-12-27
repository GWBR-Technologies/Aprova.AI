import type { PushNotice } from '@contracts/events/push-notice.event.ts';

/** `invalid-token`: o aparelho não recebe mais avisos. `retry`: recusa temporária. `rejected`: recusa definitiva. */
export type PushOutcome = 'sent' | 'invalid-token' | 'retry' | 'rejected';

export interface PushPort {
  /** Envia o mesmo aviso a cada token e devolve um resultado por token, na mesma ordem. */
  send(tokens: string[], notice: PushNotice): Promise<PushOutcome[]>;
}

/** Tempo limite, 429 ou 5xx: o BullMQ repete. */
export class TransientPushError extends Error {}

/** Requisição ou credencial recusada: repetir não resolve. */
export class PermanentPushError extends Error {}
