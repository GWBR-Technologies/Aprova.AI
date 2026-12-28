import { type ContentImagePort, ContentImagesUnavailable } from '../../application/ports/content-image.port.ts';

/** Enquanto não há armazenamento: conteúdo sem imagem continua sendo publicado e lido. */
export function unconfiguredContentImages(): ContentImagePort {
  const fail = async (): Promise<never> => {
    throw new ContentImagesUnavailable('Armazenamento das imagens das provas não configurado');
  };
  return { put: fail, get: fail };
}
