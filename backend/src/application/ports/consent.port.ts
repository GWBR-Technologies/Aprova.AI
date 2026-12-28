import type { ConsentPurpose } from '@contracts/commands/record-consent.command.ts';

export type ConsentRecord = { version: string; granted: boolean; recordedAt: Date };

export interface ConsentReader {
  /** Último registro do usuário para a finalidade; null quando ele nunca respondeu. */
  latest(userId: string, purpose: ConsentPurpose): Promise<ConsentRecord | null>;
}

/** Só acrescenta: aceites e revogações anteriores nunca são alterados. */
export interface ConsentRepository extends ConsentReader {
  append(consent: { userId: string; commandId: string; purpose: ConsentPurpose } & ConsentRecord): Promise<void>;
}
