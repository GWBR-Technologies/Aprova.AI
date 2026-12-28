export const usuario = {
  nome: 'Ana Souza',
  primeiroNome: 'Ana',
  email: 'ana.souza@exemplo.com',
  vestibularPrincipal: 'Enem',
  nivel: 4,
  nivelNome: 'Dedicado',
  xp: 860,
  xpProximoNivel: 1200,
  metaDiariaXp: 100,
  xpHoje: 75,
  streakDias: 7,
  recordeDias: 21,
  questoesTotais: 1240,
  horasEstudadas: 32,
  melhorMateria: 'Química',
  objetivoNota: 750,
  estimativaNota: 680,
} as const;

export const semana = {
  rotulos: ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'],
  concluidos: [true, true, true, true, true, false, false],
  hojeIndex: 5,
} as const;
