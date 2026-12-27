import { type ConsentVersions, isConsentValid } from '../consent-versions.ts';
import type { ConsentReader } from '../ports/consent.port.ts';

import type { ConsentPurpose } from '@contracts/commands/record-consent.command.ts';
import type { ConsentsView } from '@contracts/queries/get-consents.query.ts';

const PURPOSES: ConsentPurpose[] = ['essay_ai'];

/** Lê o write store, como GetEntitlements: o app decide com isto se mostra a tela de consentimento (§14 do guia). */
export function makeGetConsentsHandler(deps: { consents: ConsentReader; now: () => Date; versions: ConsentVersions }) {
  return async (userId: string): Promise<ConsentsView> => {
    const consents = await Promise.all(
      PURPOSES.map(async (purpose) => {
        const latest = await deps.consents.latest(userId, purpose);
        const requiredVersion = deps.versions[purpose];
        return {
          purpose,
          requiredVersion,
          granted: isConsentValid(latest, requiredVersion),
          recorded: latest && { version: latest.version, granted: latest.granted, at: latest.recordedAt.toISOString() },
        };
      }),
    );
    return { consents, asOf: deps.now().toISOString() };
  };
}
