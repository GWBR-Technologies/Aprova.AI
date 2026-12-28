/** Critérios e escala de um vestibular. Mudar critério ou escala cria outra versão. */
export type Rubric = {
  id: 'enem';
  version: number;
  criteria: readonly { id: string; name: string }[];
  maxScore: number; // por critério
  /** Textos com até este número de linhas recebem nota zero sem passar pela correção. */
  tooShortLines: number;
};

// Matriz de referência da redação do Enem: "A redação no Enem 2026, cartilha do participante" (Inep).
export const ENEM_RUBRIC: Rubric = {
  id: 'enem',
  version: 1,
  criteria: [
    { id: 'C1', name: 'Domínio da modalidade escrita formal da língua portuguesa' },
    { id: 'C2', name: 'Compreensão da proposta e do texto dissertativo-argumentativo' },
    { id: 'C3', name: 'Seleção e organização de argumentos em defesa de um ponto de vista' },
    { id: 'C4', name: 'Mecanismos linguísticos para a argumentação' },
    { id: 'C5', name: 'Proposta de intervenção, com respeito aos direitos humanos' },
  ],
  maxScore: 200,
  tooShortLines: 7,
};

const rubrics = new Map<string, Rubric>([['enem', ENEM_RUBRIC]]);

/** null para vestibulares sem rubrica aprovada: os temas deles não aceitam redações. */
export const rubricFor = (exam: string): Rubric | null => rubrics.get(exam) ?? null;
