/** Valor em reais como se escreve no Brasil. */
export const formatReais = (value: number) => `R$ ${value.toFixed(2).replace('.', ',')}`;
