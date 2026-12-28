import type { ExamId } from '@contracts/queries/get-study-profile.query';

export type ContentLicense = { label: string; url: string };

/** Licença sob a qual a banca publica as provas. Onde há questão ou tema, a tela a cita. */
export const CONTENT_LICENSES: Partial<Record<ExamId, ContentLicense>> = {
  enem: { label: 'Licença CC BY-ND 3.0', url: 'https://creativecommons.org/licenses/by-nd/3.0/deed.pt-br' },
};
