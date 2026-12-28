import type { Rubric } from './rubric.ts';

type ZeroReason = 'OFF_TOPIC' | 'WRONG_GENRE' | 'FOREIGN_LANGUAGE' | 'ANNULLED' | 'DISCONNECTED_PART';

/** O que a IA avalia, já validado: notas por critério e trechos citados. Total e destaques são do servidor. */
export type EssayGrading = {
  scores: Record<string, number>;
  zeroReason: ZeroReason | null;
  copiedLines: string[]; // linhas copiadas dos textos de apoio
  comments: { criterionId: string; quote: string; text: string }[];
};

/** Linhas escritas pelo aluno, inclusive o título. Linhas em branco não contam. */
const writtenLines = (transcript: string) => transcript.split('\n').map((line) => line.trim()).filter(Boolean);

export const isTooShort = (rubric: Rubric, transcript: string) => writtenLines(transcript).length <= rubric.tooShortLines;

/** Desconta só as linhas apontadas que existem mesmo na transcrição, cada uma uma vez. */
function ownLineCount(transcript: string, copied: string[]): number {
  const own = writtenLines(transcript);
  for (const line of copied) {
    const index = own.indexOf(line.trim());
    if (index >= 0) own.splice(index, 1);
  }
  return own.length;
}

/** Acha a citação no texto, aceitando que a IA junte linhas ou troque espaços; null se ela não existe. */
function locate(transcript: string, quote: string): { start: number; end: number } | null {
  const words = quote.split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const pattern = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  const match = new RegExp(pattern).exec(transcript);
  return match && { start: match.index, end: match.index + match[0].length };
}

const describe = (rubric: Rubric, scoreOf: (id: string) => number) => ({
  rubric: { id: rubric.id, version: rubric.version },
  maxTotal: rubric.maxScore * rubric.criteria.length,
  criteria: rubric.criteria.map(({ id, name }) => ({ id, name, score: scoreOf(id), maxScore: rubric.maxScore })),
});

export function tooShortResult(rubric: Rubric) {
  return {
    ...describe(rubric, () => 0),
    total: 0,
    strongestCriterionId: null,
    weakestCriterionId: null,
    comments: [],
    zeroReason: 'TOO_SHORT' as const,
  };
}

/** Monta o resultado: a soma e os destaques saem das notas, nunca da IA. */
export function gradingResult(rubric: Rubric, grading: EssayGrading, transcript: string) {
  if (ownLineCount(transcript, grading.copiedLines) <= rubric.tooShortLines) return tooShortResult(rubric);

  const base = describe(rubric, (id) => grading.scores[id] ?? 0);
  const scores = base.criteria.map((c) => c.score);
  const [highest, lowest] = [Math.max(...scores), Math.min(...scores)];
  // Com todas as notas iguais não há ponto forte nem ponto a melhorar. No empate, vale a ordem da rubrica.
  const criterionWith = (score: number) => (highest === lowest ? null : (base.criteria.find((c) => c.score === score)?.id ?? null));
  return {
    ...base,
    total: scores.reduce((sum, score) => sum + score, 0),
    strongestCriterionId: criterionWith(highest),
    weakestCriterionId: criterionWith(lowest),
    comments: grading.comments.flatMap(({ criterionId, quote, text }) => {
      const position = locate(transcript, quote);
      return position ? [{ criterionId, ...position, text }] : [];
    }),
    zeroReason: grading.zeroReason,
  };
}
