// POST /v1/essay-uploads: endpoint síncrono, fora do modelo de comandos. O app envia a imagem direto
// ao armazenamento com os campos devolvidos e só depois envia o comando SubmitEssay.

export type CreateEssayUploadRequest = {
  essayId: string; // UUID gerado no app
  page: number; // a partir de 1
  sizeBytes: number; // tamanho exato do arquivo JPEG; o armazenamento recusa outro tamanho
};

export type EssayUploadTicket = {
  url: string;
  fields: Record<string, string>; // campos do formulário multipart, enviados antes do arquivo
  expiresAt: string; // ISO 8601 em UTC
};
