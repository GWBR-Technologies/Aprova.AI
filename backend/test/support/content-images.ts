import { createHash } from 'node:crypto';

import { type ContentImagePort, ContentImagesUnavailable } from '../../src/application/ports/content-image.port.ts';

export const assetIdOf = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/** Dublê do armazenamento das imagens das provas; pode ser posto fora do ar. */
export function memoryContentImages() {
  const objects = new Map<string, Uint8Array>();
  const writes: string[] = [];
  const reads: string[] = [];
  let down = false;
  const reach = () => {
    if (down) throw new ContentImagesUnavailable();
  };
  const images: ContentImagePort = {
    async put(assetId, bytes) {
      reach();
      writes.push(assetId);
      objects.set(assetId, bytes);
    },
    async get(assetId) {
      reach();
      reads.push(assetId);
      return objects.get(assetId) ?? null;
    },
  };
  return {
    images,
    objects,
    writes,
    reads,
    setDown: (value: boolean) => (down = value),
    /** Guarda sem passar pela publicação e devolve o assetId. */
    add(bytes: Uint8Array) {
      const assetId = assetIdOf(bytes);
      objects.set(assetId, bytes);
      return assetId;
    },
  };
}
