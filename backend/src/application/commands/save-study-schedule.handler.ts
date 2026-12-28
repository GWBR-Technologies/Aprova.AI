import type { UnitOfWork } from '../ports/unit-of-work.port.ts';
import { acceptCommand } from './accept-command.ts';

import type { CommandEnvelope } from '@contracts/commands/command-envelope.ts';
import type { SaveStudySchedulePayload } from '@contracts/commands/save-study-schedule.command.ts';

type Deps = { uow: UnitOfWork; now: () => Date; newId: () => string };

export function makeSaveStudyScheduleHandler(deps: Deps) {
  return (userId: string, cmd: CommandEnvelope<SaveStudySchedulePayload>) =>
    deps.uow.run((tx) => {
      const now = deps.now();
      return acceptCommand(tx, userId, cmd, 'SaveStudySchedule', now, async () => {
        const version = await tx.studySchedules.replace(userId, cmd.payload, now);
        await tx.outbox.add({
          eventId: deps.newId(),
          type: 'StudyScheduleSaved',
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
