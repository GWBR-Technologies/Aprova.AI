// Uso: node --test infra/expo/launch-mode.test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const { usarSingleTop } = createRequire(import.meta.url)('./launch-mode.js');

test('a atividade principal passa a singleTop e as outras ficam como estão', () => {
  const principal = {
    $: { 'android:name': '.MainActivity', 'android:launchMode': 'singleTask' },
    'intent-filter': [
      {
        action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
        category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
      },
    ],
  };
  const outra = { $: { 'android:name': '.Outra', 'android:launchMode': 'singleTask' } };
  usarSingleTop({ manifest: { application: [{ $: { 'android:name': '.MainApplication' }, activity: [principal, outra] }] } });
  assert.equal(principal.$['android:launchMode'], 'singleTop');
  assert.equal(outra.$['android:launchMode'], 'singleTask');
});
