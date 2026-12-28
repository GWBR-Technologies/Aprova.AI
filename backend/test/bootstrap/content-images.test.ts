import pino from 'pino';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { cachedContentImagesFromEnv, contentImagesFromEnv, storageClientFromEnv } from '../../src/bootstrap/storage.ts';

const logger = pino({ level: 'silent' });
const complete = {
  STORAGE_ENDPOINT: 'https://armazenamento.invalid',
  STORAGE_REGION: 'regiao-de-teste',
  STORAGE_ACCESS_KEY_ID: 'chave',
  STORAGE_SECRET_ACCESS_KEY: 'segredo-de-teste',
  CONTENT_BUCKET_NAME: 'provas',
  CONTENT_CACHE_DIR: '/tmp/cache-das-provas',
};
function stub(env: Partial<typeof complete>) {
  for (const name of Object.keys(complete)) vi.stubEnv(name, env[name as keyof typeof complete] ?? '');
}
const forApi = () => cachedContentImagesFromEnv(storageClientFromEnv(), logger);
const forPublish = () => contentImagesFromEnv(storageClientFromEnv());

afterEach(() => vi.unstubAllEnvs());

describe('configuração das imagens das provas', () => {
  it.each([{}, { ...complete, CONTENT_BUCKET_NAME: '' }])('sem o bucket, os dois sobem e as imagens ficam indisponíveis', async (env) => {
    stub(env);
    await expect(forApi().get('a')).rejects.toThrow('não configurado');
    await expect(forPublish().put('a', new Uint8Array())).rejects.toThrow('não configurado');
  });

  it('a API exige a pasta do cache; a publicação, não', () => {
    stub({ ...complete, CONTENT_CACHE_DIR: '' });
    expect(forApi).toThrow('Variável de ambiente obrigatória ausente: CONTENT_CACHE_DIR');
    expect(forPublish).not.toThrow();
    stub(complete);
    expect(forApi).not.toThrow();
  });

  it('o bucket sem as credenciais impede a partida', () => {
    stub({ CONTENT_BUCKET_NAME: 'provas', CONTENT_CACHE_DIR: '/tmp/cache-das-provas' });
    expect(forApi).toThrow('STORAGE_ENDPOINT');
    expect(forPublish).toThrow('STORAGE_ENDPOINT');
  });
});
