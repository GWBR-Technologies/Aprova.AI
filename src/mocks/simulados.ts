export type Simulado =
  | { id: string; titulo: string; status: 'andamento'; questaoAtual: number; total: number; duracaoSeg: number; restanteSeg: number }
  | { id: string; titulo: string; status: 'concluido'; total: number; acertos: number }
  // O Enem pergunta a língua estrangeira nas provas que têm versão em inglês e em espanhol.
  | { id: string; titulo: string; status: 'disponivel'; total: number; duracaoSeg: number; perguntaLingua: boolean };

export const simulados: readonly Simulado[] = [
  { id: 's1', titulo: 'Enem 2023 · 1º dia', status: 'andamento', questaoAtual: 41, total: 90, duracaoSeg: 5.5 * 3600, restanteSeg: 4 * 3600 + 32 * 60 },
  { id: 's2', titulo: 'Enem 2022 · 1º dia', status: 'concluido', total: 90, acertos: 65 },
  { id: 's3', titulo: 'Enem 2022 · 2º dia', status: 'disponivel', total: 90, duracaoSeg: 5 * 3600, perguntaLingua: false },
  { id: 's4', titulo: 'Enem 2021 · 1º dia', status: 'disponivel', total: 90, duracaoSeg: 5.5 * 3600, perguntaLingua: true },
];

export type ResultadoSimulado = {
  titulo: string;
  acertos: number;
  total: number;
  tempoGastoSeg: number;
  tempoTotalSeg: number;
  areas: readonly { nome: string; acertos: number; total: number }[];
  /** O tema das questões é opcional: sem ele não há onde indicar o foco. */
  focar: { tema: string; erros: number } | null;
};

// O resultado mostra acertos, sem nota estimada (decisão de 27/12/2026).
export const resultadoSimulado: ResultadoSimulado = {
  titulo: 'Enem 2022 · 1º dia',
  acertos: 65,
  total: 90,
  tempoGastoSeg: 4 * 3600 + 58 * 60,
  tempoTotalSeg: 5.5 * 3600,
  areas: [
    { nome: 'Linguagens', acertos: 31, total: 45 },
    { nome: 'C. Humanas', acertos: 34, total: 45 },
  ],
  focar: { tema: 'Interpretação de gráficos', erros: 6 },
};
