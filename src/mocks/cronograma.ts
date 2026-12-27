export type Bloco = { id: string; titulo: string; horario: string; dias: string; vestibular: 'enem' | 'fuvest' | 'unicamp' | 'outros' };

export const diasSemana = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;
export const diasIniciais = [false, true, true, true, true, true, false];

export const blocosIniciais: readonly Bloco[] = [
  { id: 'c1', titulo: 'Matemática · Funções', horario: '19:00 · 45 min', dias: 'Segunda e quinta', vestibular: 'enem' },
  { id: 'c2', titulo: 'Química · Estequiometria', horario: '19:00 · 45 min', dias: 'Terça e sexta', vestibular: 'enem' },
  { id: 'c3', titulo: 'Revisão da fila de erros', horario: '18:30 · 30 min', dias: 'Quarta', vestibular: 'enem' },
];
