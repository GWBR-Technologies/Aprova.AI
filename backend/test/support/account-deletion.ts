import type { OutboxMessage } from '../../src/application/messages.ts';
import { type AccessRevocationPort, AccessRevocationRejected } from '../../src/application/ports/access-revocation.port.ts';
import type { Delivery } from '../../src/application/ports/queue.port.ts';

import type { RequestAccountDeletionPayload } from '@contracts/commands/request-account-deletion.command.ts';
import type { CommandEnvelope } from '@contracts/commands/command-envelope.ts';

export const deletionCommand = (commandId: string, payload: RequestAccountDeletionPayload = {}): CommandEnvelope<RequestAccountDeletionPayload> => ({
  commandId,
  issuedAt: '2026-10-31T12:00:00Z',
  payload,
});

export const deliveryOf = (message: OutboxMessage, attemptsMade = 0): Delivery => ({ jobId: 'job-1', message, attemptsMade, maxAttempts: 5 });

/** Provedor falso: cada código só pode ser trocado uma vez, e a revogação pode ser posta fora do ar. */
export function fakeRevocation() {
  const usedCodes: string[] = [];
  const revoked: string[] = [];
  let down = false;
  const port: AccessRevocationPort = {
    async exchange(code) {
      if (usedCodes.includes(code)) throw new AccessRevocationRejected('Código já usado');
      usedCodes.push(code);
      return `token-de-${code}`;
    },
    async revoke(token) {
      if (down) throw new Error('Provedor fora do ar');
      revoked.push(token);
    },
  };
  return { port, usedCodes, revoked, setDown: (value: boolean) => (down = value) };
}
