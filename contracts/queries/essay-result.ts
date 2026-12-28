/** Por que a redação recebeu nota zero. */
export type EssayZeroReason =
  | 'TOO_SHORT' // até 7 linhas; a correção não é descontada do mês
  | 'OFF_TOPIC'
  | 'WRONG_GENRE'
  | 'FOREIGN_LANGUAGE'
  | 'ANNULLED'
  | 'DISCONNECTED_PART'
  | 'COPY';

/** Comentário sobre um trecho da transcrição, entre as posições `start` (inclusiva) e `end` (exclusiva). */
export type EssayComment = {
  criterionId: string;
  start: number;
  end: number;
  text: string;
};

/** Avaliação estimada por IA; não é a nota oficial da prova. */
export type EssayResult = {
  rubric: { id: 'enem' | 'fuvest'; version: number };
  total: number | null; // null quando a rubrica não define a soma
  maxTotal: number | null;
  criteria: { id: string; name: string; score: number; maxScore: number }[];
  strongestCriterionId: string | null; // null com nota zero ou com todas as notas iguais
  weakestCriterionId: string | null;
  comments: EssayComment[];
  zeroReason: EssayZeroReason | null;
};
