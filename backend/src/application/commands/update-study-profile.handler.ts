import type { UnitOfWork } from '../ports/unit-of-work.port.ts';
import { acceptCommand } from './accept-command.ts';

import type { CommandEnvelope } from '@contracts/commands/command-envelope.ts';
import type { UpdateStudyProfilePayload } from '@contracts/commands/update-study-profile.command.ts';

type Deps = { uow: UnitOfWork; now: () => Date; newId: () => string };

export function makeUpdateStudyProfileHandler(deps: Deps) {
  return (userId: string, cmd: CommandEnvelope<UpdateStudyProfilePayload>) =>
    deps.uow.run((tx) => {
      const now = deps.now();
      return acceptCommand(tx, userId, cmd, 'UpdateStudyProfile', now, async () => {
        const version = await tx.studyProfiles.merge(userId, cmd.payload, { answeredAt: new Date(cmd.issuedAt), now });
        await tx.outbox.add({
          eventId: deps.newId(),
          type: 'StudyProfileUpdated',
          version: 1,
          occurredAt: now.toISOString(),
          aggregateId: userId,
          aggregateVersion: version,
          correlationId: cmd.commandId,
          causationId: cmd.commandId,
          payload: { userId },
        });
      });
    });
}
