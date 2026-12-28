import type { Rubric } from './rubric.ts';

/** Proposta a aprovar: diferença média máxima, no total do Enem, para a versão do prompt poder ser liberada. */
export const MAX_MEAN_TOTAL_DIFFERENCE = 80;

export type ScoredEssay = { id: string; grader: Record<string, number>; ai: Record<string, number> };

type Agreement = {
  graderMean: number;
  aiMean: number;
  /** Média das diferenças sem o sinal: o quanto a IA erra. É a do critério de aceite. */
  meanDifference: number;
  /** Média das diferenças com o sinal: positiva quando a IA dá notas mais altas. */
  bias: number;
};

export type GradingComparison = {
  criteria: ({ id: string; name: string } & Agreement)[];
  total: Agreement;
  essays: { id: string; grader: number; ai: number }[];
};

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

function agreement(pairs: { grader: number; ai: number }[]): Agreement {
  return {
    graderMean: mean(pairs.map((p) => p.grader)),
    aiMean: mean(pairs.map((p) => p.ai)),
    meanDifference: mean(pairs.map((p) => Math.abs(p.ai - p.grader))),
    bias: mean(pairs.map((p) => p.ai - p.grader)),
  };
}

function scoreOf(scores: Record<string, number>, criterionId: string): number {
  const score = scores[criterionId];
  if (score === undefined) throw new Error(`Nota ausente: ${criterionId}`);
  return score;
}

/** Compara as notas da IA com as do corretor; null sem nenhuma redação para comparar. */
export function compareGradings(rubric: Rubric, essays: ScoredEssay[]): GradingComparison | null {
  if (essays.length === 0) return null;
  const totalOf = (scores: Record<string, number>) => rubric.criteria.reduce((sum, { id }) => sum + scoreOf(scores, id), 0);
  const totals = essays.map(({ id, grader, ai }) => ({ id, grader: totalOf(grader), ai: totalOf(ai) }));
  return {
    criteria: rubric.criteria.map(({ id, name }) => ({
      id,
      name,
      ...agreement(essays.map((essay) => ({ grader: scoreOf(essay.grader, id), ai: scoreOf(essay.ai, id) }))),
    })),
    total: agreement(totals),
    essays: totals,
  };
}

/** Quem ficou de fora pode ser justamente o caso difícil: a média sem ele não libera a versão. */
export function acceptance(comparison: GradingComparison | null, leftOut: number): 'met' | 'not-met' | 'inconclusive' {
  if (!comparison || leftOut > 0) return 'inconclusive';
  return comparison.total.meanDifference <= MAX_MEAN_TOTAL_DIFFERENCE ? 'met' : 'not-met';
}
