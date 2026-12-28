import { afterEach, describe, expect, it, vi } from 'vitest';

import { originEnv } from '../../src/bootstrap/env.ts';

afterEach(() => vi.unstubAllEnvs());

describe('origem de um site', () => {
  it.each(['https://exemplo.com', 'https://exemplo.com:8443', 'http://localhost:3000'])('aceita %s', (value) => {
    vi.stubEnv('ORIGEM', value);
    expect(originEnv('ORIGEM')).toBe(value);
  });

  it.each(['*', 'https://exemplo.com/', 'https://exemplo.com/pagina', 'http://exemplo.com', 'exemplo.com', 'null'])('recusa %s', (value) => {
    vi.stubEnv('ORIGEM', value);
    expect(() => originEnv('ORIGEM')).toThrow('Variável de ambiente inválida: ORIGEM');
  });

  it('é opcional', () => {
    vi.stubEnv('ORIGEM', '');
    expect(originEnv('ORIGEM')).toBeUndefined();
  });
});
