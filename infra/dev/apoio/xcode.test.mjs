// node --test infra/dev/apoio/xcode.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseXcode, pickIphone, xcodeProblem } from './xcode.mjs';

const xcode = (major, minor) => ({ major, minor });
const problem = (version, changes) => xcodeProblem({ xcode: version, hasSceneSupport: true, simulatorApp: 'com.apple.iphonesimulator', ...changes });

test('lê a versão do Xcode, com e sem número menor', () => {
  assert.deepEqual(parseXcode('Xcode 26.4.1\nBuild version 17E202'), xcode(26, 4));
  assert.deepEqual(parseXcode('Xcode 27\nBuild version 18A1'), xcode(27, 0));
  assert.equal(parseXcode(null), null);
});

test('aceita do 26.4 em diante', () => {
  assert.equal(problem(xcode(26, 4)), null);
  assert.equal(problem(xcode(26, 6), { hasSceneSupport: false }), null);
  assert.match(problem(xcode(26, 3)), /26\.4 ou mais novo/);
  assert.match(problem(xcode(16, 4)), /26\.4 ou mais novo/);
});

test('aceita o 27 só com o ciclo de vida por cenas e o simulador reconhecido', () => {
  assert.equal(problem(xcode(27, 0)), null);
  assert.equal(problem(xcode(27, 2), { simulatorApp: null }), null);
  assert.match(problem(xcode(27, 0), { hasSceneSupport: false }), /ainda não abre/);
  assert.match(problem(xcode(27, 2), { simulatorApp: 'com.apple.dt.Xcode' }), /não reconhece o simulador/);
});

const list = (devices) => JSON.stringify({ devices });
const iphone26 = { name: 'iPhone 17', udid: 'A', state: 'Shutdown' };
const iphone27 = { name: 'iPhone 18', udid: 'B', state: 'Booted' };
const both = { 'com.apple.CoreSimulator.SimRuntime.iOS-26-4': [iphone26], 'com.apple.CoreSimulator.SimRuntime.iOS-27-2': [iphone27] };

test('escolhe o iPhone da linha do Xcode, mesmo com outro aberto', () => {
  assert.equal(pickIphone(list(both), xcode(26, 6)), 'A');
  assert.equal(pickIphone(list(both), xcode(27, 2)), 'B');
});

test('prefere o que já está aberto e ignora iPad', () => {
  const devices = [{ ...iphone26, udid: 'C', state: 'Booted' }, iphone26, { name: 'iPad Air', udid: 'D', state: 'Booted' }];
  assert.equal(pickIphone(list({ 'com.apple.CoreSimulator.SimRuntime.iOS-26-4': devices }), xcode(26, 6)), 'C');
});

test('sem iPhone da linha, não escolhe nenhum', () => {
  assert.equal(pickIphone(list({ 'com.apple.CoreSimulator.SimRuntime.iOS-27-2': [iphone27] }), xcode(26, 6)), null);
  assert.equal(pickIphone(null, xcode(26, 6)), null);
});
