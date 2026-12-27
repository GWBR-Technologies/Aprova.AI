import { Unauthenticated } from '../errors.ts';
import type { Tx } from '../ports/unit-of-work.port.ts';

/** O token de acesso continua válido por alguns minutos depois do pedido de exclusão: quem barra é a conta. */
export async function requireActiveAccount(tx: Tx, userId: string): Promise<void> {
  if (!(await tx.accounts.isActive(userId))) throw new Unauthenticated();
}
