import type { UnitOfWork } from '../ports/unit-of-work.port.ts';
import { acceptCommand } from './accept-command.ts';

import type { CommandEnvelope } from '@contracts/commands/command-envelope.ts';
import type { RegisterPushTokenPayload } from '@contracts/commands/register-push-token.command.ts';

type Deps = { uow: UnitOfWork; now: () => Date };

/**
 * Comando técnico (§1.7 do guia): grava só o registro do aparelho. Não publica evento, porque nada
 * o consumiria e o token não deve sair do banco.
 */
export function makeRegisterPushTokenHandler(deps: Deps) {
  return (userId: string, cmd: CommandEnvelope<RegisterPushTokenPayload>) =>
    deps.uow.run((tx) => {
      const now = deps.now();
      return acceptCommand(tx, userId, cmd, 'RegisterPushToken', now, () => tx.pushTokens.register(userId, cmd.payload.token, now));
    });
}
