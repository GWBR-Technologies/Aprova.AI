import { describe, expect, it } from 'vitest';

import { localDay } from './local-day.ts';

describe('localDay', () => {
  it('mantém 31/10/2026 às 23h59 de Brasília no dia 31, embora já seja dia 1 em UTC', () => {
    expect(localDay(new Date('2026-11-01T02:59:59Z'))).toBe('2026-10-31');
  });

  it('vira o dia à meia-noite de Brasília', () => {
    expect(localDay(new Date('2026-11-01T03:00:00Z'))).toBe('2026-11-01');
  });
});
