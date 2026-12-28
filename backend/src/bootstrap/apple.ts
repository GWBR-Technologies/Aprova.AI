import { createPrivateKey, type KeyObject } from 'node:crypto';

import type { AccessRevocationPort } from '../application/ports/access-revocation.port.ts';
import { appleAccessRevocation } from '../infrastructure/auth/apple.access-revocation.adapter.ts';
import { optionalEnv, requireEnv } from './env.ts';

const TIMEOUT_MS = 5_000;

/** O arquivo .p8 inteiro em base64, porque os arquivos de variáveis não aceitam várias linhas. */
function privateKeyEnv(name: string): KeyObject {
  const invalid = new Error(`Variável de ambiente inválida: ${name}`);
  let key: KeyObject;
  try {
    key = createPrivateKey(Buffer.from(requireEnv(name), 'base64').toString('utf8'));
  } catch {
    throw invalid;
  }
  if (key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw invalid;
  return key;
}

/** Sem as três variáveis, devolve null. Só parte delas é erro de configuração. */
export function appleRevocationFromEnv(now: () => Date): AccessRevocationPort | null {
  if (!['APPLE_TEAM_ID', 'APPLE_KEY_ID', 'APPLE_PRIVATE_KEY'].some(optionalEnv)) return null;
  return appleAccessRevocation({
    clientId: requireEnv('APPLE_CLIENT_ID'),
    teamId: requireEnv('APPLE_TEAM_ID'),
    keyId: requireEnv('APPLE_KEY_ID'),
    privateKey: privateKeyEnv('APPLE_PRIVATE_KEY'),
    timeoutMs: TIMEOUT_MS,
    now,
  });
}
