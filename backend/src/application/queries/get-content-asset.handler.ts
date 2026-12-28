import { type ContentImageType, contentImageType } from '../../domain/content/image.ts';
import { NotFound } from '../errors.ts';
import { type ContentImagePort, ContentImagesUnavailable } from '../ports/content-image.port.ts';
import type { ContentReadStore } from '../ports/content-read-models.port.ts';

type Deps = { reads: Pick<ContentReadStore, 'isAssetPublished'>; images: Pick<ContentImagePort, 'get'> };
type ContentAsset = { type: ContentImageType; bytes: Uint8Array };

/**
 * Só entrega imagem de item publicado: a consulta vem antes de tudo, para a retirada valer também para
 * o que está em cache. `unchanged` evita ler o arquivo quando o app já tem a cópia.
 */
export function makeGetContentAssetHandler(deps: Deps) {
  return async (assetId: string, { cached }: { cached: boolean }): Promise<ContentAsset | 'unchanged'> => {
    if (!(await deps.reads.isAssetPublished(assetId))) throw new NotFound();
    if (cached) return 'unchanged';

    const bytes = await deps.images.get(assetId);
    const type = bytes && contentImageType(bytes);
    // A publicação só é gravada depois do envio: a falta é um problema do armazenamento, não do pedido.
    if (!type) throw new ContentImagesUnavailable('Imagem publicada ausente ou inválida no armazenamento');
    return { type, bytes };
  };
}
