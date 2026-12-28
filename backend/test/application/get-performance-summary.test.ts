import { describe, expect, it } from 'vitest';

import type { AccuracyRow, PerformanceReadStore } from '../../src/application/ports/performance.port.ts';
import { makeGetPerformanceSummaryHandler } from '../../src/application/queries/get-performance-summary.handler.ts';
import { localDay } from '../../src/domain/study/local-day.ts';

const now = new Date('2026-10-31T12:00:00Z');
const asOf = new Date('2026-10-30T12:00:00Z');
const row = (subject: string | null, correct: number, answered: number, over: Partial<AccuracyRow> = {}): AccuracyRow => ({
  area: 'humanas',
  subject,
  correct,
  answered,
  reviewDue: 0,
  asOf,
  ...over,
});

const summary = (reads: Partial<PerformanceReadStore> = {}) =>
  makeGetPerformanceSummaryHandler({
    reads: { accuracy: async () => [], mockExams: async () => [], essays: async () => [], focusSince: async () => [], ...reads },
    now: () => now,
    dayOf: localDay,
  })('user-1');
const questions = async (rows: AccuracyRow[]) => (await summary({ accuracy: async () => rows })).questions;

describe('desempenho do aluno', () => {
  it('sem dado nenhum, responde tudo zerado no instante da consulta', async () => {
    const view = await summary();
    expect(view).toMatchObject({
      questions: { total: { answered: 0, correct: 0 }, bySubject: [], strongestSubject: null, weakestSubject: null },
      mockExams: { completed: 0, recent: [] },
      essays: { corrected: 0, byRubric: [] },
      focus: { last30DaysSeconds: 0 },
      reviewDueCount: 0,
      asOf: now.toISOString(),
    });
    expect(view.questions.byArea).toEqual(['linguagens', 'matematica', 'natureza', 'humanas'].map((area) => ({ area, answered: 0, correct: 0 })));
    expect(view.focus.days.map((d) => d.date)).toEqual([25, 26, 27, 28, 29, 30, 31].map((day) => `2026-10-${day}`));
  });

  it('soma as questões sem matéria na área e no total, mas não na lista de matérias', async () => {
    const view = await summary({
      accuracy: async () => [row('História', 3, 4, { reviewDue: 1 }), row(null, 1, 5, { reviewDue: 2 }), row('Física', 2, 6, { area: 'natureza', asOf: now })],
    });
    expect(view.questions.total).toEqual({ answered: 15, correct: 6 });
    expect(view.questions.byArea).toContainEqual({ area: 'humanas', answered: 9, correct: 4 });
    expect(view.questions.bySubject).toEqual([
      { area: 'natureza', subject: 'Física', answered: 6, correct: 2 },
      { area: 'humanas', subject: 'História', answered: 4, correct: 3 },
    ]);
    expect(view.reviewDueCount).toBe(3);
    expect(view.asOf).toBe(now.toISOString());
  });

  it('só aponta matéria forte e fraca com duas amostras de dez questões', async () => {
    expect(await questions([row('História', 9, 10), row('Geografia', 0, 9)])).toMatchObject({ strongestSubject: null, weakestSubject: null });
    expect(await questions([row('História', 9, 10), row('Geografia', 1, 10), row('Sociologia', 0, 9)])).toMatchObject({
      strongestSubject: { subject: 'História' },
      weakestSubject: { subject: 'Geografia' },
    });
  });

  it('no empate vale a mais respondida, e com todas iguais não há forte nem fraca', async () => {
    expect(await questions([row('A', 5, 10), row('B', 10, 20), row('C', 1, 10), row('D', 2, 20)])).toMatchObject({
      strongestSubject: { subject: 'B' },
      weakestSubject: { subject: 'D' },
    });
    expect(await questions([row('A', 5, 10), row('B', 10, 20)])).toMatchObject({ strongestSubject: null, weakestSubject: null });
  });

  it('preenche com zero os dias sem foco e soma os últimos 30 dias desde a data certa', async () => {
    let since = '';
    const view = await summary({
      focusSince: async (_, day) => {
        since = day;
        return [
          { date: '2026-10-05', focusSeconds: 100, sessions: 1, asOf },
          { date: '2026-10-31', focusSeconds: 50, sessions: 2, asOf },
        ];
      },
    });
    expect(since).toBe('2026-10-02');
    expect(view.focus.last30DaysSeconds).toBe(150);
    expect(view.focus.days.at(-1)).toEqual({ date: '2026-10-31', focusSeconds: 50, sessions: 2 });
    expect(view.focus.days.at(0)).toEqual({ date: '2026-10-25', focusSeconds: 0, sessions: 0 });
  });
});
