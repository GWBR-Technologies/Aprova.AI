import { S3Client } from '@aws-sdk/client-s3';

export type StorageConfig = { endpoint: string; region: string; accessKeyId: string; secretAccessKey: string };

// Valores iniciais a calibrar no teste de carga.
const CONNECTION_TIMEOUT_MS = 3_000;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 2;

/** Cliente do armazenamento compatível com S3. O bucket e as regras de cada uso ficam nos adaptadores. */
export function createStorageClient({ endpoint, region, accessKeyId, secretAccessKey }: StorageConfig): S3Client {
  return new S3Client({
    endpoint,
    region,
    credentials: { accessKeyId, secretAccessKey },
    // A documentação da Oracle só mostra o bucket no caminho, e não no domínio.
    forcePathStyle: true,
    maxAttempts: MAX_ATTEMPTS,
    // Por padrão o cliente acrescenta checksums que nem todo armazenamento compatível aceita.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    requestHandler: {
      connectionTimeout: CONNECTION_TIMEOUT_MS,
      requestTimeout: REQUEST_TIMEOUT_MS,
      // Sem isto, o tempo limite só gera um aviso.
      throwOnRequestTimeout: true,
      // Interrompe também uma leitura que parou no meio.
      socketTimeout: REQUEST_TIMEOUT_MS,
    },
  });
}
