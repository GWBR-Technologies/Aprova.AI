import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { ContentImagePort } from '../../application/ports/content-image.port.ts';
import type { Logger } from '../../application/ports/logger.port.ts';

/**
 * Guarda em disco o que já foi lido do armazenamento, que cobra e limita as requisições. A cópia nunca
 * fica velha, porque a imagem não muda, e o total é o do acervo publicado, então nada é descartado.
 * Um problema no disco não impede a leitura.
 */
export function diskCachedContentImages(source: ContentImagePort, { dir, logger }: { dir: string; logger: Logger }): ContentImagePort {
  const loading = new Map<string, Promise<Uint8Array | null>>();

  async function load(assetId: string): Promise<Uint8Array | null> {
    const file = path.join(dir, assetId);
    const stored = await readFile(file).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== 'ENOENT') logger.warn({ err: err.message }, 'Cache das imagens das provas não pôde ser lido');
      return null;
    });
    if (stored) return stored;

    const bytes = await source.get(assetId);
    if (!bytes) return null;
    // O nome final só aparece com o arquivo inteiro: uma queda no meio não deixa uma imagem cortada.
    const partial = `${file}.${randomUUID()}.partial`;
    try {
      await mkdir(dir, { recursive: true });
      await writeFile(partial, bytes);
      await rename(partial, file);
    } catch (err) {
      logger.warn({ err: err instanceof Error ? err.message : 'erro desconhecido' }, 'Imagem da prova não foi guardada no cache');
      await rm(partial, { force: true }).catch(() => undefined);
    }
    return bytes;
  }

  return {
    put: (assetId, bytes) => source.put(assetId, bytes),
    get(assetId) {
      // Muitos alunos abrem o mesmo simulado ao mesmo tempo: a imagem é buscada uma vez só.
      const pending = loading.get(assetId) ?? load(assetId).finally(() => loading.delete(assetId));
      loading.set(assetId, pending);
      return pending;
    },
  };
}
