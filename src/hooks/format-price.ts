/** Valor em reais como se escreve no Brasil. O espaço não quebra, para o símbolo não ficar sozinho. */
export const formatReais = (value: number) => `R$\u00a0${value.toFixed(2).replace('.', ',')}`;
