import { useEffect, useState } from 'react';

/** Relógio do sistema, relido a cada intervalo. Com o app em segundo plano, o valor certo volta sozinho. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  return now;
}
