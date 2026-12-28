import type { VestibularId } from '@/constants/theme';

export type RedacaoItem = { id: string; tema: string; vestibular: VestibularId; data: string; nota: number };

export const redacoes: readonly RedacaoItem[] = [
  { id: 'r4', tema: 'Desafios da mobilidade urbana', vestibular: 'enem', data: '8 jul', nota: 860 },
  { id: 'r3', tema: 'Combate à desinformação', vestibular: 'enem', data: '20 jun', nota: 800 },
  { id: 'r2', tema: 'Saúde mental dos jovens', vestibular: 'enem', data: '3 jun', nota: 740 },
  { id: 'r1', tema: 'Valorização de povos tradicionais', vestibular: 'enem', data: '12 mai', nota: 680 },
];

export const temaDaRedacao = 'Desafios para a valorização de comunidades e povos tradicionais no Brasil';

export const resultadoRedacao = {
  tema: 'Desafios da mobilidade urbana no Brasil',
  nota: 860,
  deltaAnterior: 60,
  pontoForte: 'Coesão textual',
  aMelhorar: 'Proposta de intervenção',
  competencias: [
    { id: 'C1', nome: 'Norma culta', nota: 180 },
    { id: 'C2', nome: 'Compreensão do tema', nota: 180 },
    { id: 'C3', nome: 'Argumentação', nota: 160 },
    { id: 'C4', nome: 'Coesão textual', nota: 180 },
    { id: 'C5', nome: 'Proposta de intervenção', nota: 160 },
  ],
  comentarios: [
    {
      id: 'c1',
      competencia: 'C2',
      titulo: 'Compreensão do tema',
      antes: '"...a ',
      trecho: 'falta de mobilidade',
      depois: ' nas grandes cidades afeta diretamente o acesso a direitos básicos..."',
      texto: 'Bom uso do repertório sociocultural, mas falta conectar esse trecho com um dado ou exemplo concreto.',
    },
    {
      id: 'c2',
      competencia: 'C5',
      titulo: 'Proposta de intervenção',
      antes: '"...portanto, é necessário que o Governo Federal, junto às prefeituras, ',
      trecho: 'promova',
      depois: ' investimentos..."',
      texto: 'Boa proposta de intervenção, mas falta detalhar o agente executor e o meio de aplicação.',
    },
  ],
} as const;
