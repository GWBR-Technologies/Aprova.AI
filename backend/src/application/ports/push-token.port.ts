/** Aparelhos que recebem avisos. Um token pertence a uma única conta: a última que o registrou. */
export interface PushTokenRepository {
  /** Grava o token ou o transfere para `userId`, se ele já existia. */
  register(userId: string, token: string, at: Date): Promise<void>;
  listByUser(userId: string): Promise<string[]>;
  /** Remove os tokens que ainda pertencem a `userId`; os que mudaram de dono ficam. */
  remove(userId: string, tokens: string[]): Promise<void>;
  removeAllOf(userId: string): Promise<void>;
}
