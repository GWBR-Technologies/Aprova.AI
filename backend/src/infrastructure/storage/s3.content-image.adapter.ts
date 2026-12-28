import { createHash } from 'node:crypto';

import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, type S3Client } from '@aws-sdk/client-s3';

import { type ContentImagePort, ContentImagesUnavailable } from '../../application/ports/content-image.port.ts';
import { contentImageType } from '../../domain/content/image.ts';
import { isMissingObject, storageFailure } from './s3-errors.ts';

const keyOf = (assetId: string) => `content/${assetId}`;

/** Imagens das provas num bucket privado, separado do das fotos, pela API compatível com S3. */
export function s3ContentImages(client: S3Client, bucket: string): ContentImagePort {
  /** null quando o objeto não existe. */
  async function reach<T>(operation: () => Promise<T>): Promise<T | null> {
    try {
      return await operation();
    } catch (err) {
      if (isMissingObject(err)) return null;
      throw new ContentImagesUnavailable(`Falha no armazenamento das imagens das provas: ${storageFailure(err)}`);
    }
  }

  return {
    async put(assetId, bytes) {
      const target = { Bucket: bucket, Key: keyOf(assetId) };
      // Publicar de novo uma prova não reenvia as imagens que já estão lá.
      const stored = await reach(() => client.send(new HeadObjectCommand(target)));
      if (stored?.ContentLength === bytes.length) return;
      await reach(() => client.send(new PutObjectCommand({ ...target, Body: bytes, ContentType: contentImageType(bytes) ?? undefined })));
    },

    async get(assetId) {
      const bytes = await reach(async () => {
        const { Body } = await client.send(new GetObjectCommand({ Bucket: bucket, Key: keyOf(assetId) }));
        return Body?.transformToByteArray();
      });
      if (!bytes) return null;
      // Um arquivo cortado ou trocado não pode chegar ao aluno nem ficar no cache em disco.
      if (createHash('sha256').update(bytes).digest('hex') !== assetId) throw new ContentImagesUnavailable('Imagem da prova diferente da publicada');
      return bytes;
    },
  };
}
