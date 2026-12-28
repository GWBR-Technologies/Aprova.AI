import { createHash, timingSafeEqual } from 'node:crypto';

import { optionalEnv } from './env.ts';

const ENTRY = /^([\w-]{1,40}):([0-9a-f]{64})$/i;

/**
 * Lê TEAM_API_KEYS, com pares `nome:sha256-da-chave` separados por vírgula. O servidor só conhece os
 * hashes. Sem a variável, devolve null e as rotas da equipe não existem.
 */
export function teamKeysFromEnv(): ((key: string) => string | null) | null {
  const raw = optionalEnv('TEAM_API_KEYS');
  if (raw === undefined) return null;
  const keys = raw.split(',').map((entry) => {
    const [, name, hash] = ENTRY.exec(entry.trim()) ?? [];
    if (!name || !hash) throw new Error('Variável de ambiente inválida: TEAM_API_KEYS');
    return { name, hash: Buffer.from(hash, 'hex') };
  });
  return (key) => {
    const presented = createHash('sha256').update(key).digest();
    return keys.find(({ hash }) => timingSafeEqual(hash, presented))?.name ?? null;
  };
}
