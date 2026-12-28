export type Mensagem = { id: string; autor: 'aluno' | 'assistente'; texto: string };

export const conversaExemplo: readonly Mensagem[] = [
  { id: 'm1', autor: 'aluno', texto: 'Por que o coeficiente b não muda a inclinação da reta, só o a?' },
  {
    id: 'm2',
    autor: 'assistente',
    texto:
      'Pense no a como a "velocidade" com que a reta sobe ou desce a cada passo, e por isso ele controla a inclinação. Já o b só desloca a reta inteira para cima ou para baixo, sem mudar o ângulo. Se você testar f(x) = 2x e f(x) = 2x + 5 no mesmo gráfico, vai ver duas retas paralelas: mesma inclinação, alturas diferentes.',
  },
];

export const sugestoes = ['Mostrar exemplo gráfico', 'Testar com uma questão'] as const;
export const transcricaoExemplo = 'Por que o coeficiente b não muda a inclinação da reta?';
