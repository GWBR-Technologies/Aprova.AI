import { createHash } from 'node:crypto';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { teamKeysFromEnv } from '../../src/bootstrap/team-keys.ts';

const hashOf = (key: string) => createHash('sha256').update(key).digest('hex');

afterEach(() => vi.unstubAllEnvs());

describe('chaves da equipe', () => {
  it('reconhece cada chave configurada pelo nome, inclusive as duas de uma troca', () => {
    vi.stubEnv('TEAM_API_KEYS', `ana:${hashOf('antiga')}, ana:${hashOf('nova')},painel-1:${hashOf('outra').toUpperCase()}`);
    const verify = teamKeysFromEnv();
    expect(['antiga', 'nova', 'outra', 'errada', ''].map((key) => verify?.(key))).toEqual(['ana', 'ana', 'painel-1', null, null]);
  });

  it('sem a variável, não há acesso', () => {
    vi.stubEnv('TEAM_API_KEYS', '');
    expect(teamKeysFromEnv()).toBeNull();
  });

  it.each(['ana', 'ana:chave-em-claro', `:${hashOf('x')}`, `ana:${hashOf('x')},`])('derruba a partida com um valor inválido, sem mostrá-lo', (value) => {
    vi.stubEnv('TEAM_API_KEYS', value);
    expect(() => teamKeysFromEnv()).toThrow(/^Variável de ambiente inválida: TEAM_API_KEYS$/);
  });
});
