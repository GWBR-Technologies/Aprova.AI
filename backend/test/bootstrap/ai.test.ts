import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { aiConnectionFromEnv, FAKE_AI_KEY } from '../../src/bootstrap/ai.ts';

const FAKE = {
  AI_FAKE_URL: 'http://127.0.0.1:4010/v1',
  NODE_ENV: 'development',
  DATABASE_URL: 'postgres://ninguem@127.0.0.1:1/nada',
  OPENAI_API_KEY: '',
};
const load = (env: Record<string, string>) => {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  return aiConnectionFromEnv();
};

beforeEach(() => vi.stubEnv('AI_FAKE_URL', ''));
afterEach(() => vi.unstubAllEnvs());

describe('endereço da IA', () => {
  it('usa sempre o endereço oficial sem AI_FAKE_URL, mesmo com OPENAI_BASE_URL no ambiente', () => {
    const env = { OPENAI_API_KEY: 'chave-de-teste', OPENAI_BASE_URL: 'http://127.0.0.1:4010/v1', NODE_ENV: 'development' };
    expect(load(env)).toEqual({ baseURL: 'https://api.openai.com/v1', apiKey: 'chave-de-teste', simulated: false });
  });

  it('exige a chave sem AI_FAKE_URL', () => {
    expect(() => load({ OPENAI_API_KEY: '' })).toThrow('Variável de ambiente obrigatória ausente: OPENAI_API_KEY');
  });

  it.each(['development', 'test'])('aceita o servidor simulado local com NODE_ENV=%s', (NODE_ENV) => {
    expect(load({ ...FAKE, NODE_ENV })).toEqual({ baseURL: FAKE.AI_FAKE_URL, apiKey: FAKE_AI_KEY, simulated: true });
  });

  // Cada linha muda uma condição só: qualquer uma delas basta para impedir o uso em produção.
  it.each([
    ['NODE_ENV de produção', { NODE_ENV: 'production' }, 'NODE_ENV'],
    ['NODE_ENV de homologação', { NODE_ENV: 'staging' }, 'NODE_ENV'],
    ['NODE_ENV vazio', { NODE_ENV: '' }, 'NODE_ENV'],
    ['chave verdadeira no ambiente', { OPENAI_API_KEY: 'segredo' }, 'OPENAI_API_KEY'],
    ['banco remoto', { DATABASE_URL: 'postgres://aprova:segredo@postgres:5432/aprovaai' }, 'banco'],
    ['banco remoto pelo parâmetro host', { DATABASE_URL: 'postgres://aprova:segredo@localhost/aprovaai?host=postgres' }, 'banco'],
    ['servidor em outra máquina', { AI_FAKE_URL: 'http://ia.exemplo.com/v1' }, 'local'],
    ['servidor em outra máquina por HTTPS', { AI_FAKE_URL: 'https://ia.exemplo.com/v1' }, 'local'],
    ['endereço inválido', { AI_FAKE_URL: 'nada' }, 'local'],
  ])('recusa: %s', (_, change, reason) => {
    const attempt = () => load({ ...FAKE, ...change });
    expect(attempt).toThrow('AI_FAKE_URL recusada');
    expect(attempt).toThrow(reason);
    expect(attempt).not.toThrow('segredo');
  });
});
