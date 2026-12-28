import type { CommandEnvelope } from '@contracts/commands/command-envelope';
import type { RequestAccountDeletionPayload } from '@contracts/commands/request-account-deletion.command';

import { apiPost, session } from '@/core/api/http';
import { confirmWithApple } from '@/core/api/provider-sign-in';
import { newCommand } from '@/core/outbox/commands';

export type DeletionRequest = CommandEnvelope<RequestAccountDeletionPayload>;

/** `null` quando o aluno desiste na tela da Apple. Sem resposta do servidor, reenvie o mesmo pedido. */
export async function prepareAccountDeletion(): Promise<DeletionRequest | null> {
  if (session.getProvider() !== 'apple') return newCommand<RequestAccountDeletionPayload>({});
  const apple = await confirmWithApple();
  return apple ? newCommand<RequestAccountDeletionPayload>({ appleAuthorizationCode: apple.authorizationCode }) : null;
}

/** O pedido vai direto, fora da fila: só vale com o aluno online e na tela. */
export function requestAccountDeletion(request: DeletionRequest): Promise<void> {
  return session.requestDeletion(() => apiPost('/v1/commands/request-account-deletion', request));
}
