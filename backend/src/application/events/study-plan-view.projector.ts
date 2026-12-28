import type { Tx } from '../ports/unit-of-work.port.ts';

// Mesma estratégia do projetor de redações: estado atual do agregado, aplicado por versão.

export async function projectStudyProfileView(tx: Tx, userId: string): Promise<boolean> {
  const profile = await tx.studyProfiles.find(userId);
  if (!profile) return false;
  const { version, ...fields } = profile;
  return tx.studyReadModels.upsertProfileView({ ...fields, aggregateVersion: version });
}

export async function projectStudyScheduleView(tx: Tx, userId: string): Promise<boolean> {
  const schedule = await tx.studySchedules.find(userId);
  if (!schedule) return false;
  const { version, ...fields } = schedule;
  return tx.studyReadModels.upsertScheduleView({ ...fields, aggregateVersion: version });
}
