import { useQuery } from '@tanstack/react-query';

import type { RecordConsentPayload } from '@contracts/commands/record-consent.command';
import type { ConsentsView } from '@contracts/queries/get-consents.query';

import { apiGet } from '@/core/api/http';
import { pendingPayloads } from '@/core/outbox/commands';

import { essayConsentKey } from './query-keys';

export type EssayConsent = { requiredVersion: string; granted: boolean };

/** Aceite do uso de IA. Um aceite ainda na fila deste aparelho já vale para a tela. */
export function useEssayConsent(userId: string) {
  return useQuery({
    queryKey: essayConsentKey(userId),
    queryFn: async (): Promise<EssayConsent> => {
      const view = await apiGet<ConsentsView>('/v1/me/consents');
      const consent = view.consents.find((item) => item.purpose === 'essay_ai');
      if (!consent) throw new Error('A resposta não traz o aceite do uso de IA.');
      const pending = (await pendingPayloads<RecordConsentPayload>(userId, 'record-consent')).at(-1);
      const granted = pending ? pending.granted && pending.version === consent.requiredVersion : consent.granted;
      return { requiredVersion: consent.requiredVersion, granted };
    },
    staleTime: 0,
  });
}
