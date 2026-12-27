import { randomUUID } from 'node:crypto';

import { CreateBucketCommand } from '@aws-sdk/client-s3';

import type { EssayUploadForm } from '../../src/application/ports/essay-image.port.ts';
import { createStorageClient } from '../../src/infrastructure/storage/s3-client.ts';

/** Servidor S3 de teste, com objetos descartáveis; null quando as variáveis TEST_STORAGE_* faltam. */
export function testStorageConfig() {
  const { TEST_STORAGE_ENDPOINT: endpoint, TEST_STORAGE_ACCESS_KEY_ID: accessKeyId, TEST_STORAGE_SECRET_ACCESS_KEY: secretAccessKey } = process.env;
  const region = process.env.TEST_STORAGE_REGION || 'us-east-1';
  return endpoint && accessKeyId && secretAccessKey ? { endpoint, accessKeyId, secretAccessKey, region } : null;
}

/** Um bucket novo por suíte, para uma não ver os objetos da outra. */
export async function createTestBucket(config: NonNullable<ReturnType<typeof testStorageConfig>>) {
  const client = createStorageClient(config);
  const bucket = `teste-${randomUUID()}`;
  await client.send(new CreateBucketCommand({ Bucket: bucket }));
  return { client, bucket };
}

/** Envia um arquivo como o app faz: os campos assinados e, por último, o arquivo. */
export function postForm({ url, fields }: EssayUploadForm, bytes: Uint8Array<ArrayBuffer>) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append('file', new Blob([bytes]));
  return fetch(url, { method: 'POST', body: form });
}
