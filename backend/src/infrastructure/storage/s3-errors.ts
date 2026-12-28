/** HEAD responde NotFound; GET, NoSuchKey. Um bucket inexistente (NoSuchBucket) continua sendo erro. */
export const isMissingObject = (err: unknown): boolean => err instanceof Error && (err.name === 'NotFound' || err.name === 'NoSuchKey');

/** Só o nome, o código de rede e o status: o erro do cliente pode trazer a chave do objeto e os cabeçalhos assinados. */
export function storageFailure(err: unknown): string {
  const { name, code, $metadata } = (err ?? {}) as { name?: string; code?: string; $metadata?: { httpStatusCode?: number } };
  return [name, code, $metadata?.httpStatusCode].filter((part) => part !== undefined).join(' ');
}
