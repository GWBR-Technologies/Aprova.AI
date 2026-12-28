import type { ConsentPurpose } from '../commands/record-consent.command.ts';

export type Consent = {
  purpose: ConsentPurpose;
  requiredVersion: string; // versão do texto que o app precisa mostrar
  granted: boolean; // true só com aceite vigente de requiredVersion
  recorded: { version: string; granted: boolean; at: string } | null; // último registro do aluno; `at` em ISO 8601 UTC
};

export type ConsentsView = {
  consents: Consent[];
  asOf: string; // ISO 8601 em UTC
};
