import type { S3Client } from '@aws-sdk/client-s3';

import type { ContentImagePort } from '../application/ports/content-image.port.ts';
import type { EssayImagePort } from '../application/ports/essay-image.port.ts';
import type { Logger } from '../application/ports/logger.port.ts';
import { diskCachedContentImages } from '../infrastructure/storage/disk-cache.content-image.adapter.ts';
import { createStorageClient } from '../infrastructure/storage/s3-client.ts';
import { s3ContentImages } from '../infrastructure/storage/s3.content-image.adapter.ts';
import { s3EssayImages } from '../infrastructure/storage/s3.essay-image.adapter.ts';
import { unconfiguredContentImages } from '../infrastructure/storage/unconfigured.content-image.adapter.ts';
import { unconfiguredEssayImages } from '../infrastructure/storage/unconfigured.essay-image.adapter.ts';
import { optionalEnv, requireEnv } from './env.ts';

const STORAGE_VARIABLES = ['STORAGE_ENDPOINT', 'STORAGE_REGION', 'STORAGE_ACCESS_KEY_ID', 'STORAGE_SECRET_ACCESS_KEY'];
const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];

/** As fotos e as credenciais só trafegam por HTTPS; HTTP vale apenas para um servidor local. */
function requireEndpoint(): string {
  const value = requireEnv('STORAGE_ENDPOINT');
  const url = URL.parse(value);
  const allowed = url?.protocol === 'https:' || (url?.protocol === 'http:' && LOOPBACK.includes(url.hostname));
  if (!allowed) throw new Error('Variável de ambiente inválida: STORAGE_ENDPOINT');
  return value;
}

/** Cliente do armazenamento; null sem nenhuma variável. Configurado pela metade, o processo não sobe. */
export function storageClientFromEnv(): S3Client | null {
  if (!STORAGE_VARIABLES.some(optionalEnv)) return null;
  return createStorageClient({
    endpoint: requireEndpoint(),
    region: requireEnv('STORAGE_REGION'),
    accessKeyId: requireEnv('STORAGE_ACCESS_KEY_ID'),
    secretAccessKey: requireEnv('STORAGE_SECRET_ACCESS_KEY'),
  });
}

/** Fotos das redações. Sem PHOTO_BUCKET_NAME, o envio responde 503 e nenhuma redação é aceita. */
export function essayImagesFromEnv(client: S3Client | null, logger: Logger): EssayImagePort {
  const bucket = optionalEnv('PHOTO_BUCKET_NAME');
  if (!bucket) {
    logger.warn({}, 'Fotos sem armazenamento: o envio de redação responde 503 e a exclusão de conta não apaga fotos');
    return unconfiguredEssayImages();
  }
  // PHOTO_BUCKET_NAME sem as credenciais é um erro de configuração: cita a primeira variável que falta.
  if (!client) throw new Error('Variável de ambiente obrigatória ausente: STORAGE_ENDPOINT');
  return s3EssayImages(client, bucket);
}

/** Imagens das provas. Sem CONTENT_BUCKET_NAME, só o conteúdo sem imagem é publicado e lido. */
export function contentImagesFromEnv(client: S3Client | null): ContentImagePort {
  const bucket = optionalEnv('CONTENT_BUCKET_NAME');
  if (!bucket) return unconfiguredContentImages();
  if (!client) throw new Error('Variável de ambiente obrigatória ausente: STORAGE_ENDPOINT');
  return s3ContentImages(client, bucket);
}

/** Na API, toda leitura passa pelo disco: com o bucket configurado, CONTENT_CACHE_DIR é obrigatória. */
export function cachedContentImagesFromEnv(client: S3Client | null, logger: Logger): ContentImagePort {
  const images = contentImagesFromEnv(client);
  if (!optionalEnv('CONTENT_BUCKET_NAME')) {
    logger.warn({}, 'Imagens das provas sem armazenamento: a leitura delas responde 503');
    return images;
  }
  return diskCachedContentImages(images, { dir: requireEnv('CONTENT_CACHE_DIR'), logger });
}
