import type { ConsentVersions } from '../consent-versions.ts';
import { InvalidCommand } from '../errors.ts';
import type { UnitOfWork } from '../ports/unit-of-work.port.ts';
import { acceptCommand } from './accept-command.ts';

import type { CommandEnvelope } from '@contracts/commands/command-envelope.ts';
import type { RecordConsentPayload } from '@contracts/commands/record-consent.command.ts';

type Deps = { uow: UnitOfWork; now: () => Date; versions: ConsentVersions };

/** Acrescenta um aceite ou uma revogação ao histórico. Não publica evento: nada é derivado dele. */
export function makeRecordConsentHandler(deps: Deps) {
  return (userId: string, cmd: CommandEnvelope<RecordConsentPayload>) =>
    deps.uow.run((tx) => {
      const now = deps.now();
      const { purpose, version, granted } = cmd.payload;
      return acceptCommand(tx, userId, cmd, 'RecordConsent', now, async () => {
        // Só se aceita o texto em vigor. Revogar vale sempre, qualquer que seja a versão.
        if (granted && version !== deps.versions[purpose]) throw new InvalidCommand('Versão do consentimento não está em vigor');
        await tx.consents.append({ userId, commandId: cmd.commandId, purpose, version, granted, recordedAt: now });
      });
    });
}
