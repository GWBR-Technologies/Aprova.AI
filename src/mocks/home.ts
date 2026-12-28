export type Desempenho = { materia: string; acerto: number; respondidas: number };

export const materiaForte: Desempenho = { materia: 'Química', acerto: 86, respondidas: 214 };
export const materiaFraca: Desempenho = { materia: 'Matemática', acerto: 54, respondidas: 128 };

export type Atividade = { id: string; titulo: string; detalhe: string; quando: string; destino: '/simulados' | '/fila-revisao' | '/redacao' };

export const proximasAtividades: readonly Atividade[] = [
  { id: 'a1', titulo: 'Continuar simulado Enem 2023', detalhe: 'Questão 41 de 90', quando: 'Hoje, 19h', destino: '/simulados' },
  { id: 'a2', titulo: 'Revisar questões de Matemática', detalhe: '12 questões na fila', quando: 'Amanhã, 18h', destino: '/fila-revisao' },
  { id: 'a3', titulo: 'Escrever uma nova redação', detalhe: 'Estilo Enem', quando: 'Sábado, 9h', destino: '/redacao' },
];

export const diasDaSemana = [
  { rotulo: 'S', numero: 21, atividades: 1 },
  { rotulo: 'T', numero: 22, atividades: 0 },
  { rotulo: 'Q', numero: 23, atividades: 2 },
  { rotulo: 'Q', numero: 24, atividades: 1 },
  { rotulo: 'S', numero: 25, atividades: 0 },
  { rotulo: 'S', numero: 26, atividades: 1 },
  { rotulo: 'D', numero: 27, atividades: 0 },
] as const;

export const diaDeHojeIndex = 3;
