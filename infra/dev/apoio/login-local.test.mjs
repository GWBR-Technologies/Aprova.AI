// node --test infra/dev/apoio/login-local.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';

const script = path.join(import.meta.dirname, 'login-local.mjs');
const local = {
  NODE_ENV: 'development',
  LOGIN_LOCAL_URL: 'http://127.0.0.1:34020',
  DATABASE_URL: 'postgres://aprova_admin@127.0.0.1:35432/aprovaai_local',
};
const load = (changes) => spawnSync(process.execPath, ['--import', script, '-e', 'console.log("subiu")'], { encoding: 'utf8', env: { ...local, ...changes } });

test('sobe em desenvolvimento, com tudo na própria máquina', () => {
  assert.equal(load({}).stdout.trim(), 'subiu');
});

for (const [name, changes] of Object.entries({
  'em produção': { NODE_ENV: 'production' },
  'sem dizer o ambiente': { NODE_ENV: '' },
  'com o banco em outra máquina': { DATABASE_URL: 'postgres://aprova_admin@banco.exemplo.invalid/aprovaai' },
  'com o emissor em outra máquina': { LOGIN_LOCAL_URL: 'http://login.exemplo.invalid' },
  'sem o emissor': { LOGIN_LOCAL_URL: '' },
})) {
  test(`recusa ${name}`, () => {
    const { status, stdout } = load(changes);
    assert.notEqual(status, 0);
    assert.equal(stdout, '');
  });
}
