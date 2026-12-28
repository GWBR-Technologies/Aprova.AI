import { useEffect, useState } from 'react';

import { getOutboxRowByResource, observeOutbox } from './instance';
import type { OutboxRow } from './outbox';

/** Linha do outbox para o recurso, atualizada a cada mudança de estado do envio. */
export function useOutboxOfResource(userId: string, resourceId: string): OutboxRow | null {
  const [row, setRow] = useState<OutboxRow | null>(null);

  useEffect(() => {
    let active = true;
    let unobserve: (() => void) | null = null;

    const refresh = () =>
      getOutboxRowByResource(userId, resourceId).then((found) => {
        if (active) setRow(found);
      });

    refresh().then(() => {
      if (!active) return;
      getOutboxRowByResource(userId, resourceId).then((found) => {
        if (found && active) unobserve = observeOutbox(found.commandId, () => void refresh());
      });
    });

    return () => {
      active = false;
      unobserve?.();
    };
  }, [userId, resourceId]);

  return row;
}
