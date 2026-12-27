/** Uma página fotografada. O dono vem sempre do token de acesso ou do banco, nunca do app. */
export type EssayPage = { userId: string; essayId: string; page: number };

export type EssayUploadForm = { url: string; fields: Record<string, string> };

/** Armazenamento privado das fotos. Toda falha de acesso vira EssayImagesUnavailable. */
export interface EssayImagePort {
  /** Assina o envio de um JPEG com exatamente `sizeBytes`, só para a chave desta página. */
  signUpload(page: EssayPage, opts: { sizeBytes: number; expiresAt: Date }): Promise<EssayUploadForm>;
  /** Tamanho da imagem guardada; null quando ela não existe. */
  sizeOf(page: EssayPage): Promise<number | null>;
  read(page: EssayPage): Promise<Uint8Array | null>;
  /** Apagar o que já não existe não é erro. */
  remove(pages: EssayPage[]): Promise<void>;
  /** Apaga tudo o que o usuário enviou, inclusive páginas sem redação. Pode ser repetido; falha se sobrar algo. */
  removeAllOf(userId: string): Promise<void>;
}

/** Armazenamento fora do ar ou não configurado: a API responde 503 e o Worker tenta de novo. */
export class EssayImagesUnavailable extends Error {
  constructor(reason = 'Armazenamento de imagens indisponível') {
    super(reason);
  }
}

/** As páginas de uma redação, de 1 a pageCount. */
export function essayPages(userId: string, essayId: string, pageCount: number): EssayPage[] {
  return Array.from({ length: pageCount }, (_, i) => ({ userId, essayId, page: i + 1 }));
}
