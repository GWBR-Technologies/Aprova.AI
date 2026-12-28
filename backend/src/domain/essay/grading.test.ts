import { describe, expect, it } from 'vitest';

import { type EssayGrading, gradingResult, isTooShort, tooShortResult } from './grading.ts';
import { ENEM_RUBRIC, rubricFor } from './rubric.ts';

// Texto e notas inventados para teste.
const lines = (count: number) => Array.from({ length: count }, (_, i) => `Linha ${i + 1} do exemplo.`);
const transcript = lines(8).join('\n');
const grade = (over: Partial<EssayGrading> = {}, text = transcript) =>
  gradingResult(ENEM_RUBRIC, { scores: { C1: 120, C2: 160, C3: 160, C4: 80, C5: 80 }, zeroReason: null, copiedLines: [], comments: [], ...over }, text);

describe('nota do Enem', () => {
  it('soma as cinco notas e destaca a maior e a menor, com a ordem da rubrica no empate', () => {
    expect(grade()).toMatchObject({
      rubric: { id: 'enem', version: 1 },
      total: 600,
      maxTotal: 1000,
      strongestCriterionId: 'C2',
      weakestCriterionId: 'C4',
      zeroReason: null,
    });
    expect(grade().criteria.map((c) => [c.id, c.score, c.maxScore])).toEqual([
      ['C1', 120, 200],
      ['C2', 160, 200],
      ['C3', 160, 200],
      ['C4', 80, 200],
      ['C5', 80, 200],
    ]);
  });

  it('não aponta ponto forte nem fraco quando todas as notas são iguais', () => {
    const all = (score: number) => ({ C1: score, C2: score, C3: score, C4: score, C5: score });
    expect(grade({ scores: all(200) })).toMatchObject({ total: 1000, strongestCriterionId: null, weakestCriterionId: null });
    expect(grade({ scores: all(0), zeroReason: 'OFF_TOPIC' })).toMatchObject({ total: 0, zeroReason: 'OFF_TOPIC', strongestCriterionId: null, weakestCriterionId: null });
  });

  it('localiza a citação na transcrição, mesmo entre linhas, e descarta a que não existe', () => {
    const { comments } = grade({
      comments: [
        { criterionId: 'C1', quote: 'Linha 2 do', text: 'a' },
        { criterionId: 'C4', quote: 'exemplo. Linha 4', text: 'b' },
        { criterionId: 'C3', quote: 'trecho inventado', text: 'c' },
        { criterionId: 'C3', quote: '  ', text: 'd' },
        { criterionId: 'C2', quote: 'Linha .* do', text: 'e' },
      ],
    });
    expect(comments.map((c) => [c.criterionId, transcript.slice(c.start, c.end)])).toEqual([
      ['C1', 'Linha 2 do'],
      ['C4', 'exemplo.\nLinha 4'],
    ]);
  });
});

describe('texto insuficiente', () => {
  it('até 7 linhas é insuficiente; o título conta e a linha em branco não', () => {
    expect(isTooShort(ENEM_RUBRIC, lines(7).join('\n\n'))).toBe(true);
    expect(isTooShort(ENEM_RUBRIC, transcript)).toBe(false);
    expect(tooShortResult(ENEM_RUBRIC)).toMatchObject({ total: 0, zeroReason: 'TOO_SHORT', strongestCriterionId: null, comments: [] });
  });

  it('desconta as linhas copiadas dos textos de apoio, só as que existem na redação', () => {
    expect(grade({ copiedLines: ['Linha 8 do exemplo.'] }).zeroReason).toBe('TOO_SHORT');
    expect(grade({ copiedLines: ['Linha que o aluno não escreveu.'] })).toMatchObject({ total: 600, zeroReason: null });
    const nine = lines(9).join('\n');
    expect(grade({ copiedLines: ['Linha 8 do exemplo.', 'Linha 8 do exemplo.'] }, nine).zeroReason).toBeNull();
  });
});

it('só o Enem tem rubrica', () => {
  expect(rubricFor('enem')).toBe(ENEM_RUBRIC);
  for (const exam of ['fuvest', 'unicamp', 'outros', 'constructor']) expect(rubricFor(exam)).toBeNull();
});
