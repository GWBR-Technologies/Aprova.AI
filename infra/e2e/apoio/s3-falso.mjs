// Armazenamento S3 de teste, na memória, com o que o backend usa: criar bucket, PUT, HEAD, GET, DELETE, listar por
// prefixo e o POST de formulário com política. NÃO confere assinatura nem credencial: só existe dentro da rede do
// teste, ou em 127.0.0.1 com S3_HTTP_PORT, que é como o infra/dev o usa. A compatibilidade com o armazenamento de
// verdade não é provada aqui.
import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';

const buckets = new Map();

const xml = (value) => value.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);
const failure = (response, status, code) =>
  response.writeHead(status, { 'content-type': 'application/xml' }).end(`<Error><Code>${code}</Code></Error>`);

async function body(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const raw = Buffer.concat(chunks);
  if (!String(request.headers['content-encoding']).includes('aws-chunked')) return raw;
  // O SDK pode mandar o corpo em pedaços "<tamanho hex>[;assinatura]\r\n<dados>\r\n", terminando em tamanho zero.
  const parts = [];
  for (let at = 0; ; ) {
    const end = raw.indexOf('\r\n', at);
    const size = Number.parseInt(raw.subarray(at, end).toString().split(';')[0], 16);
    if (!size) return Buffer.concat(parts);
    parts.push(raw.subarray(end + 2, end + 2 + size));
    at = end + 2 + size + 2;
  }
}

/** POST com política assinada: confere a validade e o tamanho, como o armazenamento de verdade faria. */
async function postForm(request, response, objects) {
  const form = await new Response(await body(request), { headers: { 'content-type': request.headers['content-type'] } }).formData();
  const file = form.get('file');
  const policy = JSON.parse(Buffer.from(form.get('Policy') ?? '', 'base64').toString() || '{}');
  if (!(Date.parse(policy.expiration) > Date.now())) return failure(response, 403, 'AccessDenied');
  const range = policy.conditions?.find((condition) => Array.isArray(condition) && condition[0] === 'content-length-range');
  if (range && (file.size < range[1] || file.size > range[2])) return failure(response, 400, 'EntityTooLarge');
  objects.set(form.get('key'), { bytes: Buffer.from(await file.arrayBuffer()), type: file.type });
  return response.writeHead(204).end();
}

async function handle(request, response) {
  const url = new URL(request.url, 'http://s3');
  const [, bucket, ...rest] = url.pathname.split('/');
  const key = decodeURIComponent(rest.join('/'));
  if (request.method === 'PUT' && !key) {
    if (!buckets.has(bucket)) buckets.set(bucket, new Map());
    return response.writeHead(200).end();
  }
  const objects = buckets.get(bucket);
  if (!objects) return failure(response, 404, 'NoSuchBucket');
  if (request.method === 'POST' && !key) return postForm(request, response, objects);
  if (request.method === 'GET' && !key) {
    const prefix = url.searchParams.get('prefix') ?? '';
    const max = Number(url.searchParams.get('max-keys') ?? 1000);
    const found = [...objects].filter(([name]) => name.startsWith(prefix)).sort();
    const contents = found.slice(0, max).map(([name, { bytes }]) => `<Contents><Key>${xml(name)}</Key><Size>${bytes.length}</Size></Contents>`);
    return response
      .writeHead(200, { 'content-type': 'application/xml' })
      .end(`<ListBucketResult><Name>${xml(bucket)}</Name><IsTruncated>${found.length > max}</IsTruncated>${contents.join('')}</ListBucketResult>`);
  }
  if (request.method === 'PUT') {
    objects.set(key, { bytes: await body(request), type: request.headers['content-type'] });
    return response.writeHead(200, { etag: '"teste"' }).end();
  }
  if (request.method === 'DELETE') {
    objects.delete(key);
    return response.writeHead(204).end();
  }
  const object = objects.get(key);
  if (!object) return failure(response, 404, 'NoSuchKey');
  response.writeHead(200, { 'content-length': object.bytes.length, 'content-type': object.type ?? 'application/octet-stream', etag: '"teste"' });
  return response.end(request.method === 'HEAD' ? undefined : object.bytes);
}

const localPort = Number(process.env.S3_HTTP_PORT);
const server = createServer((request, response) => {
  handle(request, response).catch((error) => {
    console.error(`${request.method} falhou: ${error.message}`);
    failure(response, 500, 'InternalError');
  });
});
if (localPort) server.listen(localPort, '127.0.0.1');
else server.listen(9000);
