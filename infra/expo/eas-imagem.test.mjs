// Uso: node --test infra/expo/eas-imagem.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const eas = JSON.parse(await readFile(new URL('../../eas.json', import.meta.url), 'utf8'));

test('cada perfil de build fixa a imagem do iPhone num Xcode, sem apelido que muda sozinho', () => {
  const perfis = Object.entries(eas.build);
  assert.ok(perfis.length > 0);
  for (const [nome, perfil] of perfis) {
    assert.match(perfil.ios?.image ?? '', /^macos-[a-z]+-\d+\.\d+-xcode-\d+\.\d+$/, `perfil ${nome}`);
  }
});
