// Regras da página de exclusão de conta. Uso: node --test infra/web/excluir-conta.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { enderecoDeLogin, excluirConta, lerRetorno } from './excluir-conta/fluxo.js';

const token = (conteudo) => `x.${Buffer.from(JSON.stringify(conteudo)).toString('base64url')}.y`;
const salvo = { provedor: 'google', estado: 'e1', nonce: 'n1' };
const volta = (campos) => `#${new URLSearchParams(campos)}`;

test('cada provedor recebe os parâmetros que aceita, sem escopo de nome', () => {
  const dados = { clientId: 'cliente', retorno: 'https://api.exemplo.invalid/excluir-conta/', estado: 'e1', nonce: 'n1' };
  const google = new URL(enderecoDeLogin('google', dados));
  assert.equal(google.origin, 'https://accounts.google.com');
  assert.equal(google.searchParams.get('response_type'), 'id_token');
  assert.equal(google.searchParams.get('scope'), 'openid email');
  assert.equal(google.searchParams.get('redirect_uri'), dados.retorno);
  assert.equal(google.searchParams.get('nonce'), 'n1');
  const endereco = enderecoDeLogin('apple', dados);
  assert.match(endereco, /[?&]response_type=code%20id_token&/);
  const apple = new URL(endereco);
  assert.equal(apple.origin, 'https://appleid.apple.com');
  assert.equal(apple.searchParams.get('response_mode'), 'fragment');
  assert.equal(apple.searchParams.has('scope'), false);
});

test('a volta só vale com o estado e o nonce que a página guardou', () => {
  const idToken = token({ nonce: 'n1', sub: '1' });
  assert.deepEqual(lerRetorno(volta({ id_token: idToken, state: 'e1' }), salvo), { provedor: 'google', idToken });
  assert.deepEqual(lerRetorno(volta({ id_token: idToken, state: 'outro' }), salvo), { erro: 'invalido' });
  assert.deepEqual(lerRetorno(volta({ id_token: idToken, state: 'e1' }), null), { erro: 'invalido' });
  assert.deepEqual(lerRetorno(volta({ id_token: token({ nonce: 'outro' }), state: 'e1' }), salvo), { erro: 'invalido' });
  assert.deepEqual(lerRetorno(volta({ id_token: 'lixo', state: 'e1' }), salvo), { erro: 'invalido' });
  assert.deepEqual(lerRetorno(volta({ error: 'access_denied', state: 'e1' }), salvo), { erro: 'cancelado' });
  assert.equal(lerRetorno('', salvo), null);
  assert.equal(lerRetorno('#secao', salvo), null);
});

function api(respostas) {
  const chamadas = [];
  return {
    chamadas,
    buscar: async (url, opcoes) => {
      chamadas.push({ url, corpo: JSON.parse(opcoes.body), cabecalhos: opcoes.headers });
      const [status, corpo] = respostas.shift();
      return { status, ok: status >= 200 && status < 300, json: async () => corpo };
    },
  };
}
const pedir = (buscar) =>
  excluirConta({ api: '', provedor: 'apple', idToken: 'id', buscar, novoId: () => 'c1', agora: () => new Date(0) });

test('entra sem criar conta e pede a exclusão com o token de acesso', async () => {
  const falsa = api([[200, { accessToken: 'acesso' }], [202, {}]]);
  assert.equal(await pedir(falsa.buscar), 'pedida');
  assert.deepEqual(falsa.chamadas[0].corpo, { provider: 'apple', idToken: 'id', createIfMissing: false });
  assert.equal(falsa.chamadas[1].url, '/v1/commands/request-account-deletion');
  assert.equal(falsa.chamadas[1].cabecalhos.authorization, 'Bearer acesso');
  assert.deepEqual(falsa.chamadas[1].corpo, { commandId: 'c1', issuedAt: '1970-01-01T00:00:00.000Z', payload: {} });
});

test('cada recusa da API vira um aviso, e sem login não há pedido', async () => {
  for (const [status, esperado] of [[404, 'sem-conta'], [401, 'expirado'], [409, 'em-andamento'], [429, 'muitas-tentativas'], [500, 'indisponivel']]) {
    const falsa = api([[status, { code: 'x' }]]);
    assert.equal(await pedir(falsa.buscar), esperado, String(status));
    assert.equal(falsa.chamadas.length, 1);
  }
  assert.equal(await pedir(api([[200, { accessToken: 'a' }], [503, {}]]).buscar), 'indisponivel');
  assert.equal(
    await pedir(async () => {
      throw new Error('sem rede');
    }),
    'indisponivel',
  );
});

test('a página não carrega nada de fora', () => {
  const html = readFileSync(new URL('./excluir-conta/index.html', import.meta.url), 'utf8');
  const carregados = [...html.matchAll(/<(?:script|link|img|iframe)\b[^>]*?\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(carregados, ['data:,', 'estilo.css', 'pagina.js']);
});
