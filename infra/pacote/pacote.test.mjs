// node --test infra/pacote/pacote.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

import { findContent } from './conferir.mjs';
import { preparePack } from './preparar.mjs';

const folders = [];
const folder = () => {
  const created = mkdtempSync(path.join(tmpdir(), 'pacote-'));
  folders.push(created);
  return created;
};
after(() => folders.forEach((created) => rmSync(created, { recursive: true, force: true })));

const pack = (revision) =>
  JSON.stringify({ schemaVersion: 1, revision, generatedAt: '2026-01-01T00:00:00.000Z', papers: [], topics: [], questions: [{ questionId: 'EXEMPLO' }] });
const read = (root, name) => JSON.parse(readFileSync(path.join(root, 'assets', 'content', name), 'utf8'));

test('sem origem, grava o pacote vazio', async () => {
  const root = folder();
  await preparePack({ root, env: {} });
  assert.equal(read(root, 'pack.json').questions.length, 0);
  assert.deepEqual(read(root, 'revision.json'), { schemaVersion: 1, revision: 0 });
});

test('com arquivo, usa o pacote, e uma nova instalação sem origem o mantém', async () => {
  const root = folder();
  const file = path.join(folder(), 'pacote.json');
  writeFileSync(file, pack(7));
  await preparePack({ root, env: { CONTENT_PACK_FILE: file } });
  await preparePack({ root, env: {} });
  assert.equal(read(root, 'pack.json').questions.length, 1);
  assert.equal(read(root, 'revision.json').revision, 7);
});

test('com endereço, baixa; uma resposta de erro falha sem repetir o endereço', async () => {
  const server = createServer((request, response) => {
    if (request.url === '/pacote?chave=segredo') return response.end(pack(3));
    return response.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const root = folder();
    await preparePack({ root, env: { CONTENT_PACK_URL: `${base}/pacote?chave=segredo` } });
    assert.equal(read(root, 'revision.json').revision, 3);
    await assert.rejects(preparePack({ root, env: { CONTENT_PACK_URL: `${base}/outro?chave=segredo` } }), (error) => {
      assert.match(error.message, /404/);
      assert.doesNotMatch(error.message, /segredo/);
      return true;
    });
  } finally {
    server.close();
  }
});

test('recusa endereço sem https, duas origens e formato que o app não lê', async () => {
  const root = folder();
  await assert.rejects(preparePack({ root, env: { CONTENT_PACK_URL: 'http://exemplo.invalid/p' } }), /https/);
  await assert.rejects(preparePack({ root, env: { CONTENT_PACK_URL: 'https://exemplo.invalid/p', CONTENT_PACK_FILE: 'x' } }), /só uma/);
  const file = path.join(folder(), 'pacote.json');
  writeFileSync(file, JSON.stringify({ schemaVersion: 2, revision: 1 }));
  await assert.rejects(preparePack({ root, env: { CONTENT_PACK_FILE: file } }), /schemaVersion/);
});

test('a trava barra o pacote gerado, uma cópia dele e uma pasta de carga', () => {
  const root = folder();
  const git = (...args) => execFileSync('git', ['-C', root, ...args]);
  const write = (name, content) => {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), content);
  };
  git('init', '-q');
  write('package.json', '{"name":"x"}');
  write('a/vazio.json', JSON.stringify({ schemaVersion: 1, questions: [] }));
  git('add', '.');
  assert.deepEqual(findContent({ root, staged: true }), []);

  write('assets/content/revision.json', '{"schemaVersion":1,"revision":0}');
  write('copia.json', pack(1));
  write('acervo/content.json', JSON.stringify({ contentVersion: 1, questions: [{ number: 1 }] }));
  git('add', '.');
  for (const staged of [true, false]) {
    assert.equal(findContent({ root, staged }).length, 3);
  }
});
