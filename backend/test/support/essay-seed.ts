import { randomUUID } from 'node:crypto';

import type { Database } from '../../src/infrastructure/persistence/database.ts';
import { consents, entitlements } from '../../src/infrastructure/persistence/schema.ts';
import { essayThemes } from '../../src/infrastructure/persistence/schema-content.ts';
import { exampleTheme } from './content-memory-store.ts';
import { TEST_CONSENT_VERSION } from './memory-store.ts';

/** Grava no banco o que um envio de redação exige: Premium, aceite da IA e um tema publicado. Devolve o id do tema. */
export async function seedEssayPrerequisites(db: Database, userId: string): Promise<string> {
  await db.insert(entitlements).values({ userId, plan: 'PREMIUM' }).onConflictDoNothing();
  await db.insert(consents).values({
    userId,
    commandId: randomUUID(),
    purpose: 'essay_ai',
    version: TEST_CONSENT_VERSION,
    granted: true,
    recordedAt: new Date(),
  });
  const { aggregateVersion, version, ...theme } = exampleTheme({ id: randomUUID(), application: randomUUID() });
  const now = new Date();
  await db.insert(essayThemes).values({ ...theme, version: aggregateVersion, contentVersion: version, updatedAt: now });
  return theme.id;
}
