// Emissor de login de teste. Publica as chaves nos caminhos que a API consulta no Google e na Apple e entrega
// tokens assinados a quem pedir. Só existe dentro da rede do teste; o certificado vem de uma autoridade descartável.
// Com E2E_HTTP_PORT, atende por HTTP só na própria máquina, sem certificado: é como o infra/dev o usa.
import { Buffer } from 'node:buffer';
import { createSign, generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const kid = 'e2e';
const jwks = JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid, use: 'sig', alg: 'RS256' }] });

const providers = {
  google: { iss: 'https://accounts.google.com', aud: process.env.E2E_GOOGLE_CLIENT_ID },
  apple: { iss: 'https://appleid.apple.com', aud: process.env.E2E_APPLE_CLIENT_ID },
};

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

function idToken(provider, sub, extras) {
  const now = Math.floor(Date.now() / 1000);
  const head = `${encode({ alg: 'RS256', kid })}.${encode({ ...providers[provider], ...extras, sub, iat: now, exp: now + 600 })}`;
  return `${head}.${createSign('RSA-SHA256').update(head).sign(privateKey).toString('base64url')}`;
}

function handle(request, response) {
  const url = new URL(request.url, 'https://idp');
  const json = (status, body) => response.writeHead(status, { 'content-type': 'application/json' }).end(body);
  if (url.pathname === '/oauth2/v3/certs' || url.pathname === '/auth/keys') return json(200, jwks);
  const provider = url.searchParams.get('provider');
  const sub = url.searchParams.get('sub');
  // A página web usa outra audiência e um nonce.
  const extras = Object.fromEntries(['aud', 'nonce'].flatMap((nome) => (url.searchParams.has(nome) ? [[nome, url.searchParams.get(nome)]] : [])));
  if (url.pathname === '/e2e/token' && provider in providers && sub) return json(200, JSON.stringify({ idToken: idToken(provider, sub, extras) }));
  return json(404, '{}');
}

const httpPort = Number(process.env.E2E_HTTP_PORT);
if (httpPort) createHttpServer(handle).listen(httpPort, '127.0.0.1');
else createHttpsServer({ key: readFileSync('/certs/idp.key'), cert: readFileSync('/certs/idp.pem') }, handle).listen(443);
