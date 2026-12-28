// Cria os dois buckets no servidor S3 de teste. Roda dentro da imagem do backend, que já tem o cliente S3.
// A biblioteca vem da imagem do backend, onde o script roda.
// eslint-disable-next-line import/no-unresolved
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';

const client = new S3Client({
  endpoint: process.env.STORAGE_ENDPOINT,
  region: process.env.STORAGE_REGION,
  credentials: { accessKeyId: process.env.STORAGE_ACCESS_KEY_ID, secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY },
  forcePathStyle: true,
});

for (const Bucket of ['aprovaai-fotos', 'aprovaai-provas']) {
  await client.send(new CreateBucketCommand({ Bucket })).catch((err) => {
    if (err.name !== 'BucketAlreadyOwnedByYou' && err.name !== 'BucketAlreadyExists') throw err;
  });
}
