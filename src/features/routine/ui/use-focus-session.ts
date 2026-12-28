import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import type { FocusMethod } from '@contracts/commands/record-routine-progress.command';

import { recordFocusSession } from '../commands/record-focus-session.command';

const DAY_SECONDS = 86_400;

type OpenSession = { startedAt: number; pausedAt: number | null; pausedMs: number; limit: number };

/**
 * Acompanha um período de foco e o grava quando ele termina: até o fim (`completed`) ou interrompido,
 * inclusive ao sair da tela. O tempo vem do relógio, e as pausas são somadas à parte.
 */
export function useFocusSession(userId: string, method: FocusMethod) {
  const client = useQueryClient();
  const open = useRef<OpenSession | null>(null);

  /** O cronômetro de foco está correndo; `limit` é a duração da fase. */
  const run = useCallback((limit: number = DAY_SECONDS) => {
    const session = open.current;
    if (!session) {
      open.current = { startedAt: Date.now(), pausedAt: null, pausedMs: 0, limit };
      return;
    }
    session.limit = limit;
    if (session.pausedAt !== null) {
      session.pausedMs += Date.now() - session.pausedAt;
      session.pausedAt = null;
    }
  }, []);

  const pause = useCallback(() => {
    if (open.current) open.current.pausedAt ??= Date.now();
  }, []);

  const finish = useCallback(
    (completed: boolean) => {
      const session = open.current;
      if (!session) return;
      open.current = null;

      const now = Date.now();
      const pausedMs = session.pausedMs + (session.pausedAt === null ? 0 : now - session.pausedAt);
      // Uma fase com duração fixa concluída vale a fase inteira, mesmo que o app tenha voltado depois.
      const elapsed = completed && session.limit < DAY_SECONDS ? session.limit : Math.floor((now - session.startedAt - pausedMs) / 1000);
      const focusSeconds = Math.min(elapsed, session.limit);
      if (focusSeconds < 1) return;

      recordFocusSession(client, userId, {
        method,
        startedAt: new Date(session.startedAt).toISOString(),
        focusSeconds,
        breakSeconds: Math.min(Math.round(pausedMs / 1000), DAY_SECONDS),
        completed,
      }).catch(() => undefined);
    },
    [client, userId, method],
  );

  useEffect(() => () => finish(false), [finish]);

  return useMemo(() => ({ run, pause, finish }), [run, pause, finish]);
}
