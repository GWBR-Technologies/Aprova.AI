import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsCommand, type S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';

import { type EssayImagePort, EssayImagesUnavailable, type EssayPage } from '../../application/ports/essay-image.port.ts';

const CONTENT_TYPE = 'image/jpeg';
// Fotos apagadas ao mesmo tempo na exclusão de uma conta.
const DELETE_BATCH = 20;

// O userId e o essayId são UUIDs validados: a chave nunca sai do prefixo do dono.
const prefixOf = (userId: string) => `essays/${userId}/`;
const keyOf = ({ userId, essayId, page }: EssayPage) => `${prefixOf(userId)}${essayId}/${page}`;

/** Só o nome, o código de rede e o status: o erro do cliente pode trazer a chave do objeto e os cabeçalhos assinados. */
function unavailable(err: unknown): EssayImagesUnavailable {
  const { name, code, $metadata } = (err ?? {}) as { name?: string; code?: string; $metadata?: { httpStatusCode?: number } };
  const reason = [name, code, $metadata?.httpStatusCode].filter((part) => part !== undefined).join(' ');
  return new EssayImagesUnavailable(`Falha no armazenamento de imagens: ${reason}`);
}

// HEAD responde NotFound; GET, NoSuchKey. Um bucket inexistente (NoSuchBucket) continua sendo erro.
const isMissing = (err: unknown) => err instanceof Error && (err.name === 'NotFound' || err.name === 'NoSuchKey');

/** Fotos das redações num bucket privado, pela API compatível com S3 (§7.5 do guia). */
export function s3EssayImages(client: S3Client, bucket: string): EssayImagePort {
  async function reach<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (err) {
      throw unavailable(err);
    }
  }

  const nullIfMissing = <T>(result: Promise<T>) =>
    result.catch((err: unknown) => {
      if (isMissing(err)) return null;
      throw err;
    });

  // Uma chave por vez: apagar em lote exige um checksum que varia entre os provedores.
  const deleteKeys = (keys: string[]) =>
    Promise.all(keys.map((Key) => nullIfMissing(client.send(new DeleteObjectCommand({ Bucket: bucket, Key })))));

  return {
    signUpload: (page, { sizeBytes, expiresAt }) =>
      reach(() =>
        createPresignedPost(client, {
          Bucket: bucket,
          Key: keyOf(page),
          Fields: { 'Content-Type': CONTENT_TYPE },
          Conditions: [['content-length-range', sizeBytes, sizeBytes]],
          Expires: Math.floor((expiresAt.getTime() - Date.now()) / 1000),
        }),
      ),

    sizeOf: (page) =>
      reach(async () => {
        const found = await nullIfMissing(client.send(new HeadObjectCommand({ Bucket: bucket, Key: keyOf(page) })));
        return found?.ContentLength ?? null;
      }),

    read: (page) =>
      reach(async () => {
        const found = await nullIfMissing(client.send(new GetObjectCommand({ Bucket: bucket, Key: keyOf(page) })));
        return (await found?.Body?.transformToByteArray()) ?? null;
      }),

    async remove(pages) {
      await reach(() => deleteKeys(pages.map(keyOf)));
    },

    async removeAllOf(userId) {
      await reach(async () => {
        const deleted = new Set<string>();
        for (;;) {
          // A Oracle documenta ListObjects, e não ListObjectsV2. Cada volta lista do começo o que sobrou.
          const { Contents = [] } = await client.send(new ListObjectsCommand({ Bucket: bucket, Prefix: prefixOf(userId), MaxKeys: DELETE_BATCH }));
          const keys = Contents.flatMap(({ Key }) => Key ?? []);
          if (keys.length === 0) return;
          if (keys.every((key) => deleted.has(key))) throw new Error('Fotos não foram apagadas');
          await deleteKeys(keys);
          for (const key of keys) deleted.add(key);
        }
      });
    },
  };
}
