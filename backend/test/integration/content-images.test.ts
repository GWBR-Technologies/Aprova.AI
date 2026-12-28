import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { beforeAll, describe, expect, it } from 'vitest';

import { type ContentImagePort, ContentImagesUnavailable } from '../../src/application/ports/content-image.port.ts';
import { createStorageClient } from '../../src/infrastructure/storage/s3-client.ts';
import { s3ContentImages } from '../../src/infrastructure/storage/s3.content-image.adapter.ts';
import { PNG } from '../support/content-folder.ts';
import { assetIdOf } from '../support/content-images.ts';
import { createTestBucket, testStorageConfig } from '../support/storage.ts';

const config = testStorageConfig();
const image = (n: number) => Buffer.concat([PNG, Buffer.from([n])]);

describe.skipIf(!config)('imagens das provas num armazenamento compatível com S3', () => {
  let client: S3Client;
  let bucket: string;
  let images: ContentImagePort;

  beforeAll(async () => {
    ({ client, bucket } = await createTestBucket(config!));
    images = s3ContentImages(client, bucket);
  });
  const objectOf = (assetId: string) => ({ Bucket: bucket, Key: `content/${assetId}` });

  it('guarda com o tipo real e devolve os mesmos bytes; o que não existe é null', async () => {
    const bytes = image(1);
    const assetId = assetIdOf(bytes);
    expect(await images.get(assetId)).toBeNull();
    await images.put(assetId, bytes);
    expect(bytes.equals((await images.get(assetId))!)).toBe(true);
    expect((await client.send(new HeadObjectCommand(objectOf(assetId)))).ContentType).toBe('image/png');
  });

  it('não reenvia o que já está guardado, e completa um arquivo cortado', async () => {
    const bytes = image(2);
    const assetId = assetIdOf(bytes);
    await images.put(assetId, bytes);
    const savedAt = async () => (await client.send(new HeadObjectCommand(objectOf(assetId)))).LastModified;
    const before = await savedAt();
    // O servidor guarda a hora em segundos.
    await new Promise((resolve) => setTimeout(resolve, 1_100));
    await images.put(assetId, bytes);
    expect(await savedAt()).toEqual(before);

    await client.send(new PutObjectCommand({ ...objectOf(assetId), Body: bytes.subarray(0, 5) }));
    await images.put(assetId, bytes);
    expect(bytes.equals((await images.get(assetId))!)).toBe(true);
  });

  it('não entrega um arquivo diferente do publicado', async () => {
    const assetId = assetIdOf(image(3));
    await client.send(new PutObjectCommand({ ...objectOf(assetId), Body: image(4) }));
    await expect(images.get(assetId)).rejects.toBeInstanceOf(ContentImagesUnavailable);
  });

  it('o bucket é privado: sem credenciais, a leitura é recusada', async () => {
    const assetId = assetIdOf(image(5));
    await images.put(assetId, image(5));
    expect((await fetch(`${config!.endpoint}/${bucket}/content/${assetId}`)).status).toBe(403);
    await expect(client.send(new GetObjectCommand(objectOf(assetId)))).resolves.toBeDefined();
  });

  it.each([
    ['bucket inexistente', () => s3ContentImages(client, 'bucket-que-nao-existe')],
    ['credencial recusada', () => s3ContentImages(createStorageClient({ ...config!, secretAccessKey: 'segredo-errado' }), bucket)],
    ['servidor fora do ar', () => s3ContentImages(createStorageClient({ ...config!, endpoint: 'http://127.0.0.1:1' }), bucket)],
  ])('%s: guardar e ler falham sem expor a chave do objeto', async (_name, broken) => {
    const bytes = image(6);
    const assetId = assetIdOf(bytes);
    const images = broken();
    for (const operation of [() => images.put(assetId, bytes), () => images.get(assetId)]) {
      const err = await operation().then(() => null, (e: unknown) => e);
      expect(err).toBeInstanceOf(ContentImagesUnavailable);
      expect((err as Error).message).not.toContain(assetId);
      expect((err as Error).cause).toBeUndefined();
    }
  });
});
