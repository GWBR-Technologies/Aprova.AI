import { and, desc, eq } from 'drizzle-orm';

import type { ConsentRepository } from '../../application/ports/consent.port.ts';
import type { Executor } from './database.ts';
import { consents } from './schema.ts';

export function consentRepository(db: Executor): ConsentRepository {
  return {
    async latest(userId, purpose) {
      // Pelo id, que segue a ordem de gravação: dois registros podem ter o mesmo instante.
      const [row] = await db
        .select({ version: consents.version, granted: consents.granted, recordedAt: consents.recordedAt })
        .from(consents)
        .where(and(eq(consents.userId, userId), eq(consents.purpose, purpose)))
        .orderBy(desc(consents.id))
        .limit(1);
      return row ?? null;
    },

    async append(consent) {
      await db.insert(consents).values(consent);
    },
  };
}
