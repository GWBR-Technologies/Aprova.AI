import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { readTimerAlertEnabled, saveTimerAlertEnabled } from './timer-alert';

const keyOf = (userId: string) => ['timer-alert', userId] as const;

/** Se o aluno pediu aviso no fim das fases, neste aparelho. Desligado até ele ligar. */
export function useTimerAlertPreference(userId: string) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: keyOf(userId),
    queryFn: () => readTimerAlertEnabled(userId),
    // Está no aparelho: não depende de conexão.
    networkMode: 'always',
    staleTime: Infinity,
  });

  const save = useCallback(
    async (enabled: boolean) => {
      await saveTimerAlertEnabled(userId, enabled);
      client.setQueryData(keyOf(userId), enabled);
    },
    [client, userId],
  );

  return { enabled: query.data, save };
}
