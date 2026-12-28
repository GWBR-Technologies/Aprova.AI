import type { AccountDeletionRecord } from '../ports/account.port.ts';
import type { UnitOfWork } from '../ports/unit-of-work.port.ts';
import { beginAccountDeletion } from './begin-account-deletion.ts';

type Deps = { uow: UnitOfWork; now: () => Date; newId: () => string };

/**
 * Depois de restaurar um backup, recomeça a exclusão das contas que já tinham sido excluídas. Recebe
 * os registros guardados fora do banco, porque o backup não tem os posteriores a ele. As sessões caem
 * aqui, e o Worker refaz o apagamento. Repetir é seguro. Devolve quantas exclusões recomeçaram.
 */
export function makeReapplyAccountDeletionsHandler(deps: Deps) {
  return (records: AccountDeletionRecord[]): Promise<number> =>
    deps.uow.run(async (tx) => {
      const now = deps.now();
      await tx.accountDeletions.addMissing(records);
      const survivors = await tx.accountDeletions.survivors();
      for (const userId of survivors) {
        await tx.refreshTokens.revokeAllOf(userId, now);
        // O backup pode ter a conta já em exclusão, sem o evento que a concluiria.
        await tx.accounts.startDeletion(userId);
        await beginAccountDeletion(tx, { userId, requestedAt: now, revocation: null, correlationId: deps.newId(), eventId: deps.newId() });
      }
      return survivors.length;
    });
}
