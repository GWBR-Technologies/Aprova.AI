import { type EssayImagePort, EssayImagesUnavailable } from '../../application/ports/essay-image.port.ts';

/**
 * Ocupa o lugar do armazenamento enquanto o provedor não é ligado: toda operação falha, então a API
 * responde 503 ao pedido de envio e nenhuma redação é aceita sem as fotos dela. A exceção é apagar as
 * fotos de uma conta: sem armazenamento nenhuma foto foi enviada, e a exclusão da conta segue.
 */
export function unconfiguredEssayImages(): EssayImagePort {
  const fail = async (): Promise<never> => {
    throw new EssayImagesUnavailable('Armazenamento de imagens não configurado');
  };
  return { signUpload: fail, sizeOf: fail, read: fail, remove: fail, removeAllOf: async () => undefined };
}
