import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import pino from 'pino';
import { beforeEach, describe, expect, it } from 'vitest';

import { ContentImagesUnavailable } from '../../src/application/ports/content-image.port.ts';
import { diskCachedContentImages } from '../../src/infrastructure/storage/disk-cache.content-image.adapter.ts';
import { PNG } from '../support/content-folder.ts';
import { memoryContentImages } from '../support/content-images.ts';

const logger = pino({ level: 'silent' });
let dir: string;
let storage: ReturnType<typeof memoryContentImages>;
const cached = (folder = dir) => diskCachedContentImages(storage.images, { dir: folder, logger });

beforeEach(async () => {
  dir = path.join(await mkdtemp(path.join(tmpdir(), 'cache-')), 'imagens');
  storage = memoryContentImages();
});

describe('cache em disco das imagens das provas', () => {
  it('lê o armazenamento uma vez, mesmo com pedidos simultâneos ou depois de reiniciar', async () => {
    const assetId = storage.add(PNG);
    const images = cached();
    const results = await Promise.all([images.get(assetId), images.get(assetId), images.get(assetId)]);
    results.push(await images.get(assetId), await cached().get(assetId));

    for (const bytes of results) expect(PNG.equals(bytes!)).toBe(true);
    expect(storage.reads).toEqual([assetId]);
    expect(await readdir(dir)).toEqual([assetId]);
  });

  it('não guarda a ausência nem a falha: a leitura seguinte tenta de novo', async () => {
    const assetId = storage.add(PNG);
    storage.objects.clear();
    const images = cached();
    expect(await images.get(assetId)).toBeNull();
    storage.setDown(true);
    await expect(images.get(assetId)).rejects.toBeInstanceOf(ContentImagesUnavailable);
    storage.setDown(false);
    storage.add(PNG);
    expect(await images.get(assetId)).not.toBeNull();
  });

  it('com o armazenamento fora do ar, entrega o que já está no disco', async () => {
    const assetId = storage.add(PNG);
    await cached().get(assetId);
    storage.setDown(true);
    expect(PNG.equals((await cached().get(assetId))!)).toBe(true);
  });

  it('um disco sem permissão ou inválido não impede a leitura', async () => {
    const assetId = storage.add(PNG);
    const file = path.join(path.dirname(dir), 'arquivo');
    await writeFile(file, 'não é pasta');
    expect(PNG.equals((await cached(file).get(assetId))!)).toBe(true);
    expect(await readFile(file, 'utf8')).toBe('não é pasta');
  });
});
