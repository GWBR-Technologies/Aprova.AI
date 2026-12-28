import { useQuery, type QueryClient } from '@tanstack/react-query';

import type { UpdateStudyProfilePayload } from '@contracts/commands/update-study-profile.command';
import type { StudyProfileView } from '@contracts/queries/get-study-profile.query';

import { apiGet } from '@/core/api/http';
import { deliverCommand, pendingPayloads, type Delivery } from '@/core/outbox/commands';

// O perfil de estudo é lido por conta, desempenho e rotina: a leitura fica aqui para as três
// compartilharem a chave e o mesmo tratamento do que ainda não chegou ao servidor.
const ROUTE = 'update-study-profile';
/** A projeção é assíncrona: logo depois de salvar, uma nova leitura ainda traria o valor antigo. */
const STALE_MS = 30_000;

export const studyProfileKey = (userId: string) => ['study-profile', userId] as const;

export function applyProfilePatch(view: StudyProfileView, patch: UpdateStudyProfilePayload): StudyProfileView {
  const { scoreGoals, ...fields } = patch;
  return { ...view, ...fields, scoreGoals: { ...view.scoreGoals, ...scoreGoals } };
}

export async function fetchStudyProfile(userId: string): Promise<StudyProfileView> {
  const view = await apiGet<StudyProfileView>('/v1/me/study-profile');
  const pending = await pendingPayloads<UpdateStudyProfilePayload>(userId, ROUTE);
  return pending.reduce(applyProfilePatch, view);
}

export function useStudyProfile(userId: string) {
  return useQuery({ queryKey: studyProfileKey(userId), queryFn: () => fetchStudyProfile(userId), staleTime: STALE_MS });
}

export async function saveStudyProfile(client: QueryClient, userId: string, patch: UpdateStudyProfilePayload): Promise<Delivery> {
  const delivery = await deliverCommand(userId, ROUTE, patch);
  if (delivery !== 'failed') {
    const queryKey = studyProfileKey(userId);
    await client.cancelQueries({ queryKey });
    client.setQueryData<StudyProfileView>(queryKey, (old) => old && applyProfilePatch(old, patch));
  }
  return delivery;
}
