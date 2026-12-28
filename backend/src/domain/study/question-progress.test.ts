import { describe, expect, it } from 'vitest';

import { foldAnswers } from './question-progress.ts';

/** Respostas ao meio-dia de Brasília; a certa é a B. */
const on = (day: string, selectedOption: string) => ({ selectedOption, answeredAt: new Date(`${day}T15:00:00Z`) });
const fold = (...answers: ReturnType<typeof on>[]) => foldAnswers(answers, 'B');

describe('foldAnswers', () => {
  it('acerto de primeira não entra na fila; sem resposta não há estado', () => {
    expect(fold(on('2026-12-01', 'B'))).toMatchObject({ correct: true, streak: 0, timesWrong: 0, lastWrongAt: null, dueOn: null });
    expect(foldAnswers([], 'B')).toBeNull();
  });

  it('erro volta em 1 dia; acertos na data, em 3 e em 7; o terceiro tira da fila', () => {
    const answers = [on('2026-12-28', 'A'), on('2026-12-29', 'B'), on('2027-01-01', 'B'), on('2027-01-08', 'B')];
    const states = answers.map((_, i) => fold(...answers.slice(0, i + 1)));
    expect(states.map((s) => [s?.streak, s?.dueOn])).toEqual([
      [0, '2026-12-29'],
      [1, '2027-01-01'],
      [2, '2027-01-08'],
      [3, null],
    ]);
    expect(states.at(-1)).toMatchObject({ timesWrong: 1, lastWrongAt: answers[0]?.answeredAt });
  });

  it('acerto atrasado conta a partir do dia em que aconteceu; antes da data, não muda nada', () => {
    expect(fold(on('2026-12-01', 'A'), on('2026-12-10', 'B'))).toMatchObject({ streak: 1, dueOn: '2026-12-13' });
    expect(fold(on('2026-12-01', 'A'), on('2026-12-01', 'B'))).toMatchObject({ correct: true, streak: 0, dueOn: '2026-12-02' });
  });

  it('um erro reinicia a contagem, inclusive depois de sair da fila', () => {
    const mastered = [on('2026-12-01', 'A'), on('2026-12-02', 'B'), on('2026-12-05', 'B'), on('2026-12-12', 'B')];
    expect(fold(on('2026-12-01', 'A'), on('2026-12-02', 'B'), on('2026-12-05', 'C'))).toMatchObject({ streak: 0, timesWrong: 2, dueOn: '2026-12-06' });
    expect(fold(...mastered, on('2026-12-20', 'B'))).toMatchObject({ streak: 3, dueOn: null });
    expect(fold(...mastered, on('2026-12-20', 'A'))).toMatchObject({ streak: 0, timesWrong: 2, dueOn: '2026-12-21' });
  });

  it('o dia é o de Brasília', () => {
    // 01:30 UTC do dia 2 ainda é dia 1 em Brasília.
    expect(foldAnswers([{ selectedOption: 'A', answeredAt: new Date('2026-12-02T01:30:00Z') }], 'B')?.dueOn).toBe('2026-12-02');
  });

  it('questão anulada guarda a última resposta, mas não conta e sai da fila', () => {
    expect(foldAnswers([on('2026-12-01', 'A')], null)).toMatchObject({ selectedOption: 'A', correct: null, timesWrong: 0, dueOn: null });
  });
});
