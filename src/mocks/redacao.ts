import type { VestibularId } from '@/constants/theme';

export type RedacaoItem = { id: string; tema: string; vestibular: VestibularId; data: string; nota: number };

export const redacoes: readonly RedacaoItem[] = [
  { id: 'r4', tema: 'Desafios da mobilidade urbana', vestibular: 'enem', data: '8 jul', nota: 880 },
  { id: 'r3', tema: 'Combate à desinformação', vestibular: 'enem', data: '20 jun', nota: 800 },
  { id: 'r2', tema: 'Saúde mental dos jovens', vestibular: 'enem', data: '3 jun', nota: 720 },
  { id: 'r1', tema: 'Valorização de povos tradicionais', vestibular: 'enem', data: '12 mai', nota: 680 },
];

export const temaDaRedacao = 'Desafios para a valorização de comunidades e povos tradicionais no Brasil';

// Texto de exemplo da transcrição; as posições dos comentários são calculadas a partir dele.
const transcricao =
  'A mobilidade urbana é um direito. No Brasil, a falta de mobilidade nas grandes cidades afeta diretamente o acesso a direitos básicos, como saúde e educação.\n' +
  'Portanto, é necessário que o Governo Federal, junto às prefeituras, promova investimentos em transporte público de qualidade.';

const comentario = (criterionId: string, trecho: string, text: string) => {
  const start = transcricao.indexOf(trecho);
  return { criterionId, start, end: start + trecho.length, text };
};

export const resultadoRedacao = {
  tema: 'Desafios da mobilidade urbana no Brasil',
  nota: 880,
  deltaAnterior: 80,
  transcricao,
  resultado: {
    rubric: { id: 'enem' as const, version: 1 },
    total: 880,
    maxTotal: 1000,
    criteria: [
      { id: 'C1', name: 'Norma culta', score: 200, maxScore: 200 },
      { id: 'C2', name: 'Compreensão do tema', score: 200, maxScore: 200 },
      { id: 'C3', name: 'Argumentação', score: 160, maxScore: 200 },
      { id: 'C4', name: 'Coesão textual', score: 200, maxScore: 200 },
      { id: 'C5', name: 'Proposta de intervenção', score: 120, maxScore: 200 },
    ],
    strongestCriterionId: 'C1',
    weakestCriterionId: 'C5',
    comments: [
      comentario('C2', 'falta de mobilidade', 'Bom recorte do tema, mas falta ligar esse trecho a um dado ou exemplo concreto.'),
      comentario('C5', 'promova', 'Boa proposta, mas falta detalhar o meio de executar a ação.'),
    ],
    zeroReason: null,
  },
};
