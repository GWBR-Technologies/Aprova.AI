import { describe, expect, it } from 'vitest';

import { coversPaper } from './paper-coverage.ts';

const q = (number: number, foreignLanguage: string | null = null) => ({ number, foreignLanguage });

describe('prova completa', () => {
  it('conta uma vez a numeração repetida nas duas línguas', () => {
    expect(coversPaper([q(1, 'en'), q(1, 'es'), q(2)], 2, ['en', 'es'])).toBe(true);
  });

  it('não está completa se faltar uma questão em qualquer das línguas', () => {
    expect(coversPaper([q(1, 'en'), q(2)], 2, ['en', 'es'])).toBe(false);
    expect(coversPaper([q(1)], 2, [])).toBe(false);
  });

  it('aceita numeração que não começa em 1', () => {
    expect(coversPaper([q(91), q(92)], 2, [])).toBe(true);
  });
});
