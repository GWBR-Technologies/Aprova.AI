/** Consumidor da fila `billing`: o relay procura aqui os pedidos de leitura que ficaram sem resposta. */
export const SUBSCRIPTION_SYNC_CONSUMER = 'billing';

export interface ProcessedEventsRepository {
  /** Registra o eventId para o consumidor; false quando ele já tinha sido processado. */
  claim(consumer: string, eventId: string): Promise<boolean>;
  has(consumer: string, eventId: string): Promise<boolean>;
  deleteProcessedBefore(before: Date): Promise<number>;
}
