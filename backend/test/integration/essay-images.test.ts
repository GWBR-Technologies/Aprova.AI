import { randomUUID } from 'node:crypto';

import { ListObjectsCommand, type S3Client } from '@aws-sdk/client-s3';
import { beforeAll, describe, expect, it } from 'vitest';

import { type EssayImagePort, EssayImagesUnavailable, type EssayPage, essayPages } from '../../src/application/ports/essay-image.port.ts';
import { createStorageClient } from '../../src/infrastructure/storage/s3-client.ts';
import { s3EssayImages } from '../../src/infrastructure/storage/s3.essay-image.adapter.ts';
import { createTestBucket, postForm, testStorageConfig } from '../support/storage.ts';

const config = testStorageConfig();
const photo = (size = 50) => Uint8Array.from({ length: size }, (_, i) => [0xff, 0xd8, 0xff][i] ?? i % 256);
const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000);

describe.skipIf(!config)('fotos num armazenamento compatível com S3', () => {
  let client: S3Client;
  let bucket: string;
  let images: EssayImagePort;

  beforeAll(async () => {
    ({ client, bucket } = await createTestBucket(config!));
    images = s3EssayImages(client, bucket);
  });

  const newPage = (over: Partial<EssayPage> = {}): EssayPage => ({ userId: randomUUID(), essayId: randomUUID(), page: 1, ...over });
  const sign = (page: EssayPage, sizeBytes = 50, expiresAt = inMinutes(10)) => images.signUpload(page, { sizeBytes, expiresAt });
  const upload = async (page: EssayPage, bytes = photo()) => expect((await postForm(await sign(page, bytes.length), bytes)).ok).toBe(true);
  const keysOf = async (userId: string) =>
    ((await client.send(new ListObjectsCommand({ Bucket: bucket, Prefix: `essays/${userId}/` }))).Contents ?? []).map((o) => o.Key);

  it('recebe a página com a autorização, lê os mesmos bytes e apaga', async () => {
    const page = newPage();
    expect(await images.sizeOf(page)).toBeNull();
    expect(await images.read(page)).toBeNull();

    await upload(page);
    expect(await keysOf(page.userId)).toEqual([`essays/${page.userId}/${page.essayId}/1`]);
    expect(await images.sizeOf(page)).toBe(50);
    expect(await images.read(page)).toEqual(photo());

    await images.remove([page]);
    expect(await images.sizeOf(page)).toBeNull();
    await expect(images.remove([page])).resolves.toBeUndefined();
  });

  it('enviar a mesma página de novo troca a foto', async () => {
    const page = newPage();
    await upload(page);
    await upload(page, photo(70));
    expect(await images.sizeOf(page)).toBe(70);
    expect(await keysOf(page.userId)).toHaveLength(1);
  });

  it('recusa tamanho diferente do informado, outro tipo, outra chave e assinatura alterada', async () => {
    const page = newPage();
    const ticket = await sign(page);
    const other = newPage();
    const altered = [
      { form: ticket, bytes: photo(49) },
      { form: ticket, bytes: photo(51) },
      { form: { ...ticket, fields: { ...ticket.fields, 'Content-Type': 'text/html' } }, bytes: photo() },
      { form: { ...ticket, fields: { ...ticket.fields, key: `essays/${other.userId}/${other.essayId}/1` } }, bytes: photo() },
      { form: { ...ticket, fields: { ...ticket.fields, 'X-Amz-Signature': '0'.repeat(64) } }, bytes: photo() },
    ];
    for (const { form, bytes } of altered) expect((await postForm(form, bytes)).ok).toBe(false);
    expect(await keysOf(page.userId)).toEqual([]);
    expect(await keysOf(other.userId)).toEqual([]);
  });

  it('recusa uma autorização vencida', async () => {
    const page = newPage();
    const ticket = await sign(page, 50, new Date(Date.now() + 1_000));
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    expect((await postForm(ticket, photo())).ok).toBe(false);
    expect(await images.sizeOf(page)).toBeNull();
  });

  it('não deixa a foto pública', async () => {
    const page = newPage();
    await upload(page);
    const url = `${config!.endpoint}/${bucket}/essays/${page.userId}/${page.essayId}/1`;
    expect((await fetch(url)).status).toBe(403);
  });

  it('apaga todas as fotos de um usuário, em várias voltas, sem tocar nas dos outros', async () => {
    const [userId, neighbour] = [randomUUID(), newPage()];
    const pages = Array.from({ length: 12 }, () => essayPages(userId, randomUUID(), 4)).flat();
    await Promise.all([...pages, neighbour].map((page) => upload(page)));

    await images.removeAllOf(userId);

    expect(await keysOf(userId)).toEqual([]);
    expect(await images.sizeOf(neighbour)).toBe(50);
    await expect(images.removeAllOf(userId)).resolves.toBeUndefined();
  });

  it('credencial recusada, bucket inexistente e servidor fora do ar viram EssayImagesUnavailable, sem a chave do objeto', async () => {
    const page = newPage();
    const denied = s3EssayImages(createStorageClient({ ...config!, secretAccessKey: 'errada' }), bucket);
    const noBucket = s3EssayImages(client, `inexistente-${randomUUID()}`);
    const down = s3EssayImages(createStorageClient({ ...config!, endpoint: 'http://127.0.0.1:9' }), bucket);

    const operations = [
      () => denied.sizeOf(page),
      () => denied.read(page),
      () => denied.remove([page]),
      () => denied.removeAllOf(page.userId),
      () => noBucket.read(page),
      () => noBucket.removeAllOf(page.userId),
      () => down.sizeOf(page),
      () => down.removeAllOf(page.userId),
    ];
    for (const operation of operations) {
      const err: unknown = await operation().catch((e: unknown) => e);
      expect(err).toBeInstanceOf(EssayImagesUnavailable);
      expect(err instanceof Error && err.message).not.toContain(page.userId);
    }
  });
});
