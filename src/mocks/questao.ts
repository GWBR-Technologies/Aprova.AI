export type Alternativa = { id: 'A' | 'B' | 'C' | 'D' | 'E'; texto: string };

type Questao = {
  vestibular: 'enem';
  /** Matéria e explicação são opcionais: a prova oficial não as traz, e a tela esconde o que faltar. */
  materia: string | null;
  numero: number;
  total: number;
  enunciado: string;
  alternativas: readonly Alternativa[];
  correta: Alternativa['id'];
  explicacao: string | null;
  xpPorAcerto: number;
  streakAposAcerto: number;
  restanteSimuladoSeg: number;
};

export const questao: Questao = {
  vestibular: 'enem',
  materia: 'Matemática',
  numero: 12,
  total: 45,
  enunciado:
    'Uma loja aumentou o preço de um produto em 20% e, em seguida, aplicou um desconto de 20% sobre o novo valor. Em relação ao preço original, o preço final ficou:',
  alternativas: [
    { id: 'A', texto: '20% menor' },
    { id: 'B', texto: '4% menor' },
    { id: 'C', texto: 'igual' },
    { id: 'D', texto: '4% maior' },
    { id: 'E', texto: '20% maior' },
  ],
  correta: 'B',
  explicacao:
    'Aumentar 20% multiplica o preço por 1,2. Aplicar 20% de desconto sobre esse novo valor multiplica por 0,8. O resultado final é 1,2 × 0,8 = 0,96 do preço original, ou seja, 4% menor. Os dois percentuais não se cancelam porque incidem sobre valores diferentes: o desconto de 20% foi calculado sobre um preço já maior.',
  xpPorAcerto: 10,
  streakAposAcerto: 8,
  restanteSimuladoSeg: 4 * 3600 + 32 * 60 + 18,
};
