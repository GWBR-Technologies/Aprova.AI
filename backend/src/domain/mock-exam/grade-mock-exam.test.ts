import { describe, expect, it } from 'vitest';

import { gradeMockExam } from './grade-mock-exam.ts';

const question = (id: string, number: number, correctOption: string | null, area = 'humanas') => ({ id, number, area, correctOption, answerKeyVersion: 1 });

describe('correção do simulado', () => {
  it('conta acertos por área, e questão em branco como erro', () => {
    const result = gradeMockExam({
      exam: 'enem',
      questions: [question('c', 3, 'A', 'natureza'), question('a', 1, 'A'), question('b', 2, 'B')],
      selected: new Map([['a', 'A'], ['b', 'C']]),
    });
    expect(result).toEqual({
      correct: 1,
      total: 3,
      byArea: [
        { area: 'humanas', correct: 1, total: 2 },
        { area: 'natureza', correct: 0, total: 1 },
      ],
      annulled: [],
      wrong: [
        { questionId: 'b', number: 2, selectedOption: 'C', correctOption: 'B', answerKeyVersion: 1 },
        { questionId: 'c', number: 3, selectedOption: null, correctOption: 'A', answerKeyVersion: 1 },
      ],
    });
  });

  it('questão anulada sai do total no Enem e vale o ponto na Fuvest', () => {
    const input = { questions: [question('a', 1, 'A'), question('b', 2, null)], selected: new Map([['a', 'A']]) };
    expect(gradeMockExam({ ...input, exam: 'enem' })).toMatchObject({ correct: 1, total: 1, annulled: [{ questionId: 'b', number: 2 }] });
    expect(gradeMockExam({ ...input, exam: 'fuvest' })).toMatchObject({ correct: 2, total: 2, annulled: [{ questionId: 'b', number: 2 }] });
  });
});
