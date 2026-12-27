import type { ConsentRecord } from './ports/consent.port.ts';

import type { ConsentPurpose } from '@contracts/commands/record-consent.command.ts';

export type ConsentVersions = Record<ConsentPurpose, string>;

/**
 * Versão do texto exigida para cada finalidade. Provisória: o texto da tela ainda será definido. Mudar
 * o valor torna insuficientes os aceites anteriores, e o app volta a perguntar.
 */
export const CONSENT_VERSIONS: ConsentVersions = { essay_ai: 'provisorio-1' };

export const isConsentValid = (consent: ConsentRecord | null, requiredVersion: string) =>
  consent !== null && consent.granted && consent.version === requiredVersion;

/** Para o que já foi enviado com aceite válido: só a revogação interrompe, e não uma versão nova do texto. */
export const isConsentRevoked = (consent: ConsentRecord | null) => consent !== null && !consent.granted;
