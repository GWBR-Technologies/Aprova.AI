import { subscriptionSyncRequested } from '../billing/subscription-sync.ts';
import { RefreshLimitReached } from '../errors.ts';
import type { UnitOfWork } from '../ports/unit-of-work.port.ts';
import { acceptCommand } from './accept-command.ts';

import type { CommandEnvelope } from '@contracts/commands/command-envelope.ts';
import type { RefreshEntitlementsPayload } from '@contracts/commands/refresh-entitlements.command.ts';

const HOUR_MS = 60 * 60_000;
export const REFRESH_HOURLY_LIMIT = 10;

type Deps = { uow: UnitOfWork; now: () => Date; newId: () => string };

/** Pede a leitura da assinatura logo depois de comprar ou restaurar, sem esperar o aviso do provedor. */
export function makeRefreshEntitlementsHandler({ uow, now, newId }: Deps) {
  return (userId: string, cmd: CommandEnvelope<RefreshEntitlementsPayload>) =>
    uow.run((tx) => {
      const at = now();
      return acceptCommand(tx, userId, cmd, 'RefreshEntitlements', at, async () => {
        // A contagem já inclui este comando, reivindicado na mesma transação. O recusado não fica no registro.
        const recent = await tx.commandLog.countSince(userId, 'RefreshEntitlements', new Date(at.getTime() - HOUR_MS));
        if (recent > REFRESH_HOURLY_LIMIT) throw new RefreshLimitReached();
        await tx.outbox.add(
          subscriptionSyncRequested({ userId, eventId: newId(), correlationId: cmd.commandId, causationId: cmd.commandId, at }),
        );
      });
    });
}
