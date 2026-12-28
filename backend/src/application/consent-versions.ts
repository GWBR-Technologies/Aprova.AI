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

/**
 * Para o que já foi enviado com aceite válido: uma versão nova do texto não interrompe. O registro só
 * falta quando os dados do aluno foram apagados, e aí também não há autorização.
 */
export const isConsentWithdrawn = (consent: ConsentRecord | null) => !consent?.granted;
