import { useCallback, useEffect, useRef, useState } from 'react';

// O tempo vem do relógio do sistema, e não da contagem de ticks: com o app em segundo plano os
// timers do JavaScript param, e o valor certo é recalculado na volta.
type Clock = { carriedMs: number; startedAt: number | null };

const STOPPED: Clock = { carriedMs: 0, startedAt: null };
const TICK_MS = 250;

function useClock() {
  const [clock, setClock] = useState<Clock>(STOPPED);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (clock.startedAt === null) return;
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [clock.startedAt]);

  const running = clock.startedAt !== null;
  const elapsedMs = clock.carriedMs + (clock.startedAt === null ? 0 : Math.max(0, now - clock.startedAt));

  const setRunning = useCallback((next: boolean) => {
    const at = Date.now();
    setNow(at);
    setClock((current) => {
      if (next) return current.startedAt === null ? { ...current, startedAt: at } : current;
      return current.startedAt === null ? current : { carriedMs: current.carriedMs + at - current.startedAt, startedAt: null };
    });
  }, []);
  const toggle = useCallback(() => setRunning(!running), [running, setRunning]);
  const reset = useCallback(() => setClock(STOPPED), []);
  /** Zera o tempo sem mudar entre parado e correndo. */
  const restart = useCallback(() => {
    const at = Date.now();
    setNow(at);
    setClock((current) => ({ carriedMs: 0, startedAt: current.startedAt === null ? null : at }));
  }, []);

  return { elapsed: Math.floor(elapsedMs / 1000), running, setRunning, toggle, reset, restart };
}

export function useStopwatch() {
  return useClock();
}

/** `onFinish` recebe o `restart` do próprio cronômetro, para encadear a fase seguinte. */
export function useCountdown(totalSeconds: number, onFinish: (restart: () => void) => void) {
  const { elapsed, ...clock } = useClock();
  const { running, restart } = clock;
  const remaining = Math.max(0, totalSeconds - elapsed);
  const finishRef = useRef(onFinish);

  useEffect(() => {
    finishRef.current = onFinish;
  }, [onFinish]);

  useEffect(() => {
    if (running && remaining === 0) finishRef.current(restart);
  }, [remaining, running, restart]);

  return { remaining, ...clock };
}

export function formatClock(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${String(hours).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
}
