// Quantos objetos há no bucket das fotos sob um prefixo. Uso: node listar-fotos.mjs <prefixo>
// A biblioteca vem da imagem do backend, onde o script roda.
// eslint-disable-next-line import/no-unresolved
import { ListObjectsCommand, S3Client } from '@aws-sdk/client-s3';

const client = new S3Client({
  endpoint: process.env.STORAGE_ENDPOINT,
  region: process.env.STORAGE_REGION,
  credentials: { accessKeyId: process.env.STORAGE_ACCESS_KEY_ID, secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY },
  forcePathStyle: true,
});
const { Contents = [] } = await client.send(new ListObjectsCommand({ Bucket: 'aprovaai-fotos', Prefix: process.argv[2] }));
console.log(Contents.length);
