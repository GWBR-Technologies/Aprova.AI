export type Simulado =
  | { id: string; titulo: string; status: 'andamento'; questaoAtual: number; total: number; duracaoSeg: number; restanteSeg: number }
  | { id: string; titulo: string; status: 'concluido'; total: number; acertos: number }
  | { id: string; titulo: string; status: 'disponivel'; total: number; duracaoSeg: number };

export const simulados: readonly Simulado[] = [
  { id: 's1', titulo: 'Enem 2023 · 1º dia', status: 'andamento', questaoAtual: 41, total: 90, duracaoSeg: 5.5 * 3600, restanteSeg: 4 * 3600 + 32 * 60 },
  { id: 's2', titulo: 'Enem 2022 · 1º dia', status: 'concluido', total: 90, acertos: 65 },
  { id: 's3', titulo: 'Enem 2022 · 2º dia', status: 'disponivel', total: 90, duracaoSeg: 5.5 * 3600 },
];

export const resultadoSimulado = {
  titulo: 'Enem 2022 · 1º dia',
  notaEstimada: 712,
  acertos: 65,
  total: 90,
  tempoGastoSeg: 4 * 3600 + 58 * 60,
  tempoTotalSeg: 5.5 * 3600,
  deltaAnterior: 38,
  areas: [
    { nome: 'Linguagens', acertos: 31, total: 45 },
    { nome: 'C. Humanas', acertos: 34, total: 45 },
  ],
  focar: { tema: 'Interpretação de gráficos', erros: 6 },
} as const;
