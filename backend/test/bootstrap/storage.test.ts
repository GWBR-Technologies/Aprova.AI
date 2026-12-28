import pino from 'pino';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EssayImagesUnavailable } from '../../src/application/ports/essay-image.port.ts';
import { essayImagesFromEnv, storageClientFromEnv } from '../../src/bootstrap/storage.ts';

const logger = pino({ level: 'silent' });
const complete = {
  STORAGE_ENDPOINT: 'https://armazenamento.invalid',
  STORAGE_REGION: 'regiao-de-teste',
  STORAGE_ACCESS_KEY_ID: 'chave',
  STORAGE_SECRET_ACCESS_KEY: 'segredo-de-teste',
  PHOTO_BUCKET_NAME: 'fotos',
};

function images(env: Partial<typeof complete>) {
  for (const name of Object.keys(complete)) vi.stubEnv(name, env[name as keyof typeof complete] ?? '');
  return essayImagesFromEnv(storageClientFromEnv(), logger);
}
const page = { userId: 'u', essayId: 'e', page: 1 };
const sign = (port: ReturnType<typeof images>) => port.signUpload(page, { sizeBytes: 10, expiresAt: new Date(Date.now() + 600_000) });

afterEach(() => vi.unstubAllEnvs());

describe('configuração do armazenamento', () => {
  it('sem nenhuma variável, ou só com o armazenamento e sem o bucket das fotos, o envio fica indisponível', async () => {
    await expect(sign(images({}))).rejects.toBeInstanceOf(EssayImagesUnavailable);
    await expect(sign(images({ ...complete, PHOTO_BUCKET_NAME: '' }))).rejects.toBeInstanceOf(EssayImagesUnavailable);
  });

  it('completa, assina com o bucket no caminho, para a chave, o tipo e o tamanho exatos', async () => {
    const { url, fields } = await sign(images(complete));
    expect(url).toBe('https://armazenamento.invalid/fotos');
    expect(fields).toMatchObject({ key: 'essays/u/e/1', 'Content-Type': 'image/jpeg' });
    const { conditions } = JSON.parse(Buffer.from(fields.Policy!, 'base64').toString()) as { conditions: unknown[] };
    expect(conditions).toEqual(
      expect.arrayContaining([['content-length-range', 10, 10], { bucket: 'fotos' }, { key: 'essays/u/e/1' }, { 'Content-Type': 'image/jpeg' }]),
    );
  });

  it('pela metade, não sobe e cita só o nome da variável', () => {
    for (const name of ['STORAGE_ENDPOINT', 'STORAGE_REGION', 'STORAGE_ACCESS_KEY_ID', 'STORAGE_SECRET_ACCESS_KEY'] as const) {
      expect(() => images({ ...complete, [name]: '' })).toThrow(`Variável de ambiente obrigatória ausente: ${name}`);
    }
    expect(() => images({ PHOTO_BUCKET_NAME: 'fotos' })).toThrow('STORAGE_ENDPOINT');
  });

  it('recusa um endereço sem HTTPS que não seja local', () => {
    for (const endpoint of ['http://armazenamento.invalid', 'armazenamento.invalid', 'ftp://localhost']) {
      expect(() => images({ ...complete, STORAGE_ENDPOINT: endpoint })).toThrow(/^Variável de ambiente inválida: STORAGE_ENDPOINT$/);
    }
    expect(() => images({ ...complete, STORAGE_ENDPOINT: 'http://127.0.0.1:9000' })).not.toThrow();
  });
});
