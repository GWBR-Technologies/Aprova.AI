// Aceite do uso de IA na redação. Fica em `core` porque a redação o pede e a conta o mostra e revoga,
// e um contexto não importa outro.
import { useQuery } from '@tanstack/react-query';

import type { RecordConsentPayload } from '@contracts/commands/record-consent.command';
import type { ConsentsView } from '@contracts/queries/get-consents.query';

import { apiGet } from '../api/http';
import { deliverCommand, pendingPayloads } from '../outbox/commands';
import { discardCommand, holdCommands, listOutbox } from '../outbox/instance';

export const essayConsentKey = (userId: string) => ['essay-consent', userId] as const;

export type EssayConsent = {
  requiredVersion: string;
  granted: boolean;
  /** Quando o servidor registrou o aceite em vigor; `null` sem aceite ou com ele ainda na fila. */
  grantedAt: string | null;
};

/** O que está na fila deste aparelho já vale para a tela. */
export function useEssayConsent(userId: string) {
  return useQuery({
    queryKey: essayConsentKey(userId),
    queryFn: async (): Promise<EssayConsent> => {
      const view = await apiGet<ConsentsView>('/v1/me/consents');
      const consent = view.consents.find((item) => item.purpose === 'essay_ai');
      if (!consent) throw new Error('A resposta não traz o aceite do uso de IA.');
      const pending = (await pendingPayloads<RecordConsentPayload>(userId, 'record-consent')).at(-1);
      const granted = pending ? pending.granted && pending.version === consent.requiredVersion : consent.granted;
      const grantedAt = granted && !pending ? (consent.recorded?.at ?? null) : null;
      return { requiredVersion: consent.requiredVersion, granted, grantedAt };
    },
    staleTime: 0,
  });
}

const record = (userId: string, version: string, granted: boolean) =>
  deliverCommand<RecordConsentPayload>(userId, 'record-consent', { purpose: 'essay_ai', version, granted });

/** Registra o aceite do texto que o aluno acabou de ler. Ele sai na fila da redação, antes dela. */
export const grantEssayConsent = (userId: string, version: string) => record(userId, version, true);

/**
 * Revoga o aceite. Antes, o que espera envio deixa de sair: um aceite ainda na fila é descartado e as
 * redações ficam paradas, para a revogação não esperar atrás delas. Registrada ou guardada a
 * revogação, os envios deste aparelho são descartados com as fotos; se o servidor a recusar, ficam.
 */
export async function revokeEssayConsent(userId: string, version: string) {
  for (const row of await listOutbox(userId)) {
    if (row.route === 'record-consent' && row.state === 'queued-locally') await discardCommand(row.commandId);
  }
  await holdCommands(userId, 'submit-essay', 'CONSENT_REQUIRED');
  const delivery = await record(userId, version, false);
  if (delivery !== 'failed') await discardUnsentEssays(userId);
  return delivery;
}

async function discardUnsentEssays(userId: string) {
  for (const row of await listOutbox(userId)) {
    if (row.route === 'submit-essay' && row.state !== 'received') await discardCommand(row.commandId);
  }
}
