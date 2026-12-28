import { generateKeyPairSync } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { appleRevocationFromEnv } from '../../src/bootstrap/apple.ts';

const p8 = (namedCurve: string) =>
  Buffer.from(generateKeyPairSync('ec', { namedCurve }).privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64');

describe('chave da Apple nas variáveis de ambiente', () => {
  const fromEnv = (env: Record<string, string>) => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    return appleRevocationFromEnv(() => new Date());
  };
  const complete = { APPLE_TEAM_ID: 'EQUIPE1234', APPLE_KEY_ID: 'CHAVE12345', APPLE_PRIVATE_KEY: p8('P-256') };

  beforeEach(() => {
    for (const name of Object.keys(complete)) vi.stubEnv(name, '');
    vi.stubEnv('APPLE_CLIENT_ID', 'com.exemplo.app');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('liga só com as três', () => {
    expect(fromEnv({})).toBeNull();
    expect(fromEnv(complete)).not.toBeNull();
  });

  it('parte delas derruba a partida, citando só o nome', () => {
    expect(() => fromEnv({ ...complete, APPLE_KEY_ID: '' })).toThrow('Variável de ambiente obrigatória ausente: APPLE_KEY_ID');
  });

  it.each([['texto que não é chave', Buffer.from('x').toString('base64')], ['chave de outra curva', p8('P-384')]])('recusa %s', (_, key) => {
    expect(() => fromEnv({ ...complete, APPLE_PRIVATE_KEY: key })).toThrow('Variável de ambiente inválida: APPLE_PRIVATE_KEY');
  });
});
