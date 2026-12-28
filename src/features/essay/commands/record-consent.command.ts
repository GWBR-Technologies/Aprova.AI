import type { RecordConsentPayload } from '@contracts/commands/record-consent.command';

import { deliverCommand } from '@/core/outbox/commands';

/** Registra o aceite do texto que o aluno acabou de ler. Ele sai na mesma fila da redação, antes dela. */
export function grantEssayConsent(userId: string, version: string) {
  const payload: RecordConsentPayload = { purpose: 'essay_ai', version, granted: true };
  return deliverCommand(userId, 'record-consent', payload);
}
