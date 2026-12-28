// Emissor de login de teste. Publica as chaves nos caminhos que a API consulta no Google e na Apple e entrega
// tokens assinados a quem pedir. Só existe dentro da rede do teste; o certificado vem de uma autoridade descartável.
import { Buffer } from 'node:buffer';
import { createSign, generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const kid = 'e2e';
const jwks = JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid, use: 'sig', alg: 'RS256' }] });

const providers = {
  google: { iss: 'https://accounts.google.com', aud: process.env.E2E_GOOGLE_CLIENT_ID },
  apple: { iss: 'https://appleid.apple.com', aud: process.env.E2E_APPLE_CLIENT_ID },
};

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

function idToken(provider, sub) {
  const now = Math.floor(Date.now() / 1000);
  const head = `${encode({ alg: 'RS256', kid })}.${encode({ ...providers[provider], sub, iat: now, exp: now + 600 })}`;
  return `${head}.${createSign('RSA-SHA256').update(head).sign(privateKey).toString('base64url')}`;
}

createServer({ key: readFileSync('/certs/idp.key'), cert: readFileSync('/certs/idp.pem') }, (request, response) => {
  const url = new URL(request.url, 'https://idp');
  const json = (status, body) => response.writeHead(status, { 'content-type': 'application/json' }).end(body);
  if (url.pathname === '/oauth2/v3/certs' || url.pathname === '/auth/keys') return json(200, jwks);
  const provider = url.searchParams.get('provider');
  const sub = url.searchParams.get('sub');
  if (url.pathname === '/e2e/token' && provider in providers && sub) return json(200, JSON.stringify({ idToken: idToken(provider, sub) }));
  return json(404, '{}');
}).listen(443);
