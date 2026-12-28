import { describe, expect, it } from 'vitest';

import { acceptance, compareGradings, MAX_MEAN_TOTAL_DIFFERENCE } from './grading-comparison.ts';
import { ENEM_RUBRIC } from './rubric.ts';

const scores = (C1: number, C2: number, C3: number, C4: number, C5: number) => ({ C1, C2, C3, C4, C5 });
const compare = (...pairs: [grader: Record<string, number>, ai: Record<string, number>][]) =>
  compareGradings(ENEM_RUBRIC, pairs.map(([grader, ai], i) => ({ id: `r${i + 1}`, grader, ai })));

describe('comparação com o corretor', () => {
  it('separa o tamanho do erro da tendência, por competência e no total', () => {
    const result = compare(
      [scores(120, 120, 120, 120, 120), scores(160, 120, 120, 120, 80)], // total igual, competências diferentes
      [scores(160, 160, 160, 160, 160), scores(120, 160, 160, 160, 160)], // IA 40 abaixo
    );
    expect(result?.criteria[0]).toMatchObject({ id: 'C1', graderMean: 140, aiMean: 140, meanDifference: 40, bias: 0 });
    expect(result?.criteria[4]).toMatchObject({ id: 'C5', graderMean: 140, aiMean: 120, meanDifference: 20, bias: -20 });
    expect(result?.total).toEqual({ graderMean: 700, aiMean: 680, meanDifference: 20, bias: -20 });
    expect(result?.essays).toEqual([
      { id: 'r1', grader: 600, ai: 600 },
      { id: 'r2', grader: 800, ai: 760 },
    ]);
  });

  it('não deixa erros opostos se anularem no critério', () => {
    const [low, high] = [scores(80, 80, 80, 80, 80), scores(120, 120, 120, 120, 120)];
    const result = compare([low, high], [high, low]);
    expect(result?.total).toMatchObject({ meanDifference: 200, bias: 0 });
    expect(acceptance(result, 0)).toBe('not-met');
  });

  it('aceita o limite exato e recusa acima dele', () => {
    const base = scores(120, 120, 120, 120, 120);
    expect(MAX_MEAN_TOTAL_DIFFERENCE).toBe(80);
    expect(acceptance(compare([base, scores(160, 160, 120, 120, 120)]), 0)).toBe('met');
    expect(acceptance(compare([base, scores(160, 160, 160, 120, 120)]), 0)).toBe('not-met');
  });

  it('não conclui nada com redação de fora ou sem nenhuma comparada', () => {
    const base = scores(120, 120, 120, 120, 120);
    expect(acceptance(compare([base, base]), 1)).toBe('inconclusive');
    expect(acceptance(null, 0)).toBe('inconclusive');
  });

  it('não compara sem redações e recusa nota ausente', () => {
    expect(compare()).toBeNull();
    expect(() => compare([scores(0, 0, 0, 0, 0), { C1: 0 }])).toThrow('Nota ausente: C2');
  });
});
