export type Badge = { id: string; nome: string; icone: 'book' | 'flame' | 'file' | 'award' | 'star' | 'check'; liberada: boolean; premium?: boolean };

export const badges: readonly Badge[] = [
  { id: 'b1', nome: '100 questões', icone: 'book', liberada: true },
  { id: 'b2', nome: '7 dias seguidos', icone: 'flame', liberada: true },
  { id: 'b3', nome: 'Primeira redação', icone: 'file', liberada: true },
  { id: 'b4', nome: 'Matéria dominada', icone: 'award', liberada: false },
  { id: 'b5', nome: '21 dias seguidos', icone: 'star', liberada: false, premium: true },
  { id: 'b6', nome: 'Simulado completo', icone: 'check', liberada: false },
];

export const desafioSemana = { titulo: 'Responda 150 questões esta semana', feito: 96, meta: 150, recompensaXp: 200, termina: 'termina em 3 dias' } as const;
