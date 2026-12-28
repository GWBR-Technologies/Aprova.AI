import type { IdentityProvider } from '@contracts/auth/auth.ts';

/** Uma conta excluída não tem linha própria: dela só resta o AccountDeletionRecord. */
export type AccountStatus = 'active' | 'deleting';

export interface AccountRepository {
  /**
   * false para uma conta em exclusão ou inexistente. A resposta vale até o fim da transação: um
   * pedido de exclusão simultâneo espera por ela.
   */
  isActive(userId: string): Promise<boolean>;
  /** Passa a conta de ativa para em exclusão e devolve o provedor de login; null se ela não estava ativa. */
  startDeletion(userId: string): Promise<IdentityProvider | null>;
  /**
   * Apaga tudo o que é do aluno em write e read, por último o usuário, e desvincula os custos de IA
   * das redações. Falha se a conta não estiver em exclusão.
   */
  erase(userId: string): Promise<void>;
  /** Apaga só as projeções. Repetir é seguro. */
  eraseReadModels(userId: string): Promise<void>;
}

/** O que falta para revogar o acesso do app no provedor de login. */
export type PendingRevocation = { authorizationCode: string } | { token: string };

/** Registro mínimo de uma exclusão. O identificador da conta é guardado só como SHA-256. */
export type AccountDeletionRecord = { accountHash: string; requestedAt: Date; completedAt: Date | null };

export interface AccountDeletionRepository {
  /** Abre o registro. Se ele já existir, a exclusão recomeça com a data do primeiro pedido. */
  open(deletion: { userId: string; requestedAt: Date; revocation: PendingRevocation | null }): Promise<void>;
  find(userId: string): Promise<(AccountDeletionRecord & { revocation: PendingRevocation | null }) | null>;
  setRevocation(userId: string, revocation: PendingRevocation | null): Promise<void>;
  complete(userId: string, at: Date): Promise<void>;
  list(): Promise<AccountDeletionRecord[]>;
  /** Acrescenta os registros que faltam; os que já existem não mudam. */
  addMissing(records: AccountDeletionRecord[]): Promise<void>;
  /** Contas registradas aqui que ainda existem no banco, por exemplo depois de restaurar um backup. */
  survivors(): Promise<string[]>;
}
