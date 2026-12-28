import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useCallback } from 'react';

import { askNotificationPermission } from './notifications';

const key = ['notification-permission'] as const;

/**
 * A permissão do aparelho, lida de novo quando o app volta ao primeiro plano: o aluno pode mudá-la
 * nos ajustes. `ask` abre o pedido do sistema e só deve sair de um toque do aluno.
 */
export function useNotificationPermission() {
  const client = useQueryClient();
  const { data } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
      return { granted, canAskAgain };
    },
    // Está no aparelho: não depende de conexão.
    networkMode: 'always',
    staleTime: 0,
  });

  const ask = useCallback(async () => {
    const granted = await askNotificationPermission();
    await client.invalidateQueries({ queryKey: key });
    return granted;
  }, [client]);

  return { permission: data, ask };
}
