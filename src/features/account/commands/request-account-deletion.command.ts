import type { CommandEnvelope } from '@contracts/commands/command-envelope';

import { apiPost, session } from '@/core/api/http';
import { confirmWithApple, forgetGoogleAccount } from '@/core/api/provider-sign-in';
import { newCommand } from '@/core/outbox/commands';
import { discardAllCommands } from '@/core/outbox/instance';

// Mesma forma do contrato publicado pelo Back-End, que ainda não está em `contracts/`.
type RequestAccountDeletionPayload = { appleAuthorizationCode?: string };

export type DeletionRequest = CommandEnvelope<RequestAccountDeletionPayload>;

/** `null` quando o aluno desiste na tela da Apple. Sem resposta do servidor, reenvie o mesmo pedido. */
export async function prepareAccountDeletion(): Promise<DeletionRequest | null> {
  if (session.getProvider() !== 'apple') return newCommand<RequestAccountDeletionPayload>({});
  const apple = await confirmWithApple();
  return apple ? newCommand<RequestAccountDeletionPayload>({ appleAuthorizationCode: apple.authorizationCode }) : null;
}

/** O pedido vai direto, fora da fila: só vale com o aluno online e na tela. */
export async function requestAccountDeletion(userId: string, request: DeletionRequest): Promise<void> {
  await apiPost('/v1/commands/request-account-deletion', request);
  // Daqui em diante a conta está em exclusão: nada que falhe abaixo pode manter a sessão aberta.
  await discardAllCommands(userId).catch(() => undefined);
  await forgetGoogleAccount().catch(() => undefined);
  await session.forget();
}
