// Carregado antes da API só no ambiente local (node --import). Troca a busca das chaves de login do Google e da
// Apple pela do emissor de teste desta máquina; o resto da conferência do token continua igual. Fica fora de
// backend/, então não existe na imagem de produção, e recusa rodar se algo aqui parecer produção.
const issuer = new URL(process.env.LOGIN_LOCAL_URL ?? '');
const database = new URL(process.env.DATABASE_URL ?? '');
const isLocal = (url) => url.hostname === '127.0.0.1';
if (process.env.NODE_ENV !== 'development' || !isLocal(issuer) || !isLocal(database)) {
  throw new Error('O login de teste só funciona em desenvolvimento, com o emissor e o banco em 127.0.0.1');
}

const KEYS = {
  'https://www.googleapis.com/oauth2/v3/certs': new URL('/oauth2/v3/certs', issuer).href,
  'https://appleid.apple.com/auth/keys': new URL('/auth/keys', issuer).href,
};

const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => realFetch(KEYS[String(input)] ?? input, init);
