/**
 * Armazenamento privado das imagens das provas, separado do das fotos dos alunos. O `assetId` é o
 * SHA-256 do arquivo: uma imagem guardada nunca muda. Toda falha de acesso vira ContentImagesUnavailable.
 */
export interface ContentImagePort {
  /** Guardar de novo a mesma imagem não faz nada. */
  put(assetId: string, bytes: Uint8Array): Promise<void>;
  get(assetId: string): Promise<Uint8Array | null>;
}

/** Fora do ar ou não configurado: a API responde 503, e a publicação é cancelada. */
export class ContentImagesUnavailable extends Error {
  constructor(reason = 'Armazenamento das imagens das provas indisponível', options?: ErrorOptions) {
    super(reason, options);
  }
}
