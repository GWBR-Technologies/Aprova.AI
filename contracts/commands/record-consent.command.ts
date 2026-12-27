/** `essay_ai`: enviar a foto da redação ao provedor de IA que a transcreve e corrige. */
export type ConsentPurpose = 'essay_ai';

export type RecordConsentPayload = {
  purpose: ConsentPurpose;
  version: string; // versão do texto mostrado ao aluno
  granted: boolean; // false revoga
};
