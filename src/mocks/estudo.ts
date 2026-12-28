export type Tema = { id: string; nome: string; respondidas: number; acerto: number | null };

export const materiaAtual = { nome: 'Matemática', respondidas: 128, acerto: 54 } as const;

export const temas: readonly Tema[] = [
  { id: 't1', nome: 'Funções', respondidas: 40, acerto: 48 },
  { id: 't2', nome: 'Razão e proporção', respondidas: 36, acerto: 61 },
  { id: 't3', nome: 'Estatística e probabilidade', respondidas: 28, acerto: 57 },
  { id: 't4', nome: 'Geometria plana', respondidas: 24, acerto: 58 },
  { id: 't5', nome: 'Matrizes e determinantes', respondidas: 0, acerto: null },
];

export const revisaoConteudo = {
  materia: 'Matemática',
  tema: 'Funções do 1º grau',
  paragrafos: [
    'Uma função do 1º grau tem a forma f(x) = ax + b, em que a e b são números reais e a é diferente de zero. O coeficiente a é chamado de coeficiente angular. Ele define a inclinação da reta e se a função é crescente (a > 0) ou decrescente (a < 0). O coeficiente b é o coeficiente linear, o valor de f(x) quando x = 0, ou seja, onde a reta cruza o eixo y.',
    'A raiz da função, o valor de x que faz f(x) = 0, é encontrada isolando x na equação ax + b = 0, o que dá x = -b/a. Esse é o ponto onde a reta cruza o eixo x, e costuma ser o primeiro passo para resolver problemas de custo, lucro e variação de preço, como os que aparecem com frequência no Enem.',
  ],
  exemplo: 'Se f(x) = 3x - 12, a raiz é x = 12/3 = 4. Isso significa que f(4) = 0, e para x maior que 4 a função é positiva.',
} as const;

export type ItemFila = { id: string; titulo: string; materia: string; erradaEm: string; status: 'pendente' | 'errou-de-novo' };

export const filaDeRevisao: readonly ItemFila[] = [
  { id: 'f1', titulo: 'Funções · aumento e desconto', materia: 'Matemática', erradaEm: '8 jul', status: 'pendente' },
  { id: 'f2', titulo: 'Estatística · média e mediana', materia: 'Matemática', erradaEm: '5 jul', status: 'errou-de-novo' },
  { id: 'f3', titulo: 'Crase · casos obrigatórios', materia: 'Português', erradaEm: '3 jul', status: 'pendente' },
  { id: 'f4', titulo: 'Estequiometria · reagente limitante', materia: 'Química', erradaEm: '30 jun', status: 'pendente' },
];

export const filaResumo = { pendentes: 9, jaRevisadas: 5 } as const;
