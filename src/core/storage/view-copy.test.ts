import { ApiRequestError } from '@/core/api/errors';

import { clearViewCopies, fetchWithCopy, readViewCopy } from './view-copy';

const mockFiles = new Map<string, string>();

jest.mock('expo-file-system', () => {
  const join = (parts: (string | { uri: string })[]) => parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');
  class Directory {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
    get exists() {
      return [...mockFiles.keys()].some((key) => key.startsWith(`${this.uri}/`));
    }
    create() {}
    delete() {
      for (const key of [...mockFiles.keys()]) if (key.startsWith(`${this.uri}/`)) mockFiles.delete(key);
    }
  }
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    create() {}
    write(content: string) {
      mockFiles.set(this.uri, content);
    }
    async text() {
      return mockFiles.get(this.uri) ?? '';
    }
  }
  return { Directory, File, Paths: { document: 'doc' } };
});

const offline = () => Promise.reject(new ApiRequestError({ kind: 'network' }));

beforeEach(() => mockFiles.clear());

describe('fetchWithCopy', () => {
  it('guarda a resposta do servidor e a devolve quando não há conexão', async () => {
    await expect(fetchWithCopy('u1', 'perfil', async () => ({ meta: 700 }))).resolves.toEqual({ meta: 700 });

    await expect(fetchWithCopy('u1', 'perfil', offline)).resolves.toEqual({ meta: 700 });
    await expect(fetchWithCopy('u2', 'perfil', offline)).rejects.toBeInstanceOf(ApiRequestError);
  });

  it('não esconde uma recusa do servidor atrás da cópia', async () => {
    await fetchWithCopy('u1', 'perfil', async () => ({ meta: 700 }));
    const refused = () => Promise.reject(new ApiRequestError({ kind: 'http', status: 409 }));

    await expect(fetchWithCopy('u1', 'perfil', refused)).rejects.toMatchObject({ status: 409 });
  });

  it('descarta uma cópia ilegível', async () => {
    mockFiles.set('doc/view-copy/u1/perfil.json', '{');

    await expect(readViewCopy('u1', 'perfil')).resolves.toBeNull();
  });

  it('apaga as cópias só do aluno pedido', async () => {
    await fetchWithCopy('u1', 'perfil', async () => 1);
    await fetchWithCopy('u2', 'perfil', async () => 2);

    clearViewCopies('u1');

    await expect(readViewCopy('u1', 'perfil')).resolves.toBeNull();
    await expect(readViewCopy('u2', 'perfil')).resolves.toBe(2);
  });
});
