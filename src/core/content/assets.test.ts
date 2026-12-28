import { ApiRequestError } from '../api/errors';
import { clearExamAssets, downloadAssets, fetchAsset } from './assets';

const mockFiles = new Set<string>();
const mockGetBytes = jest.fn();

jest.mock('@/core/api/http', () => ({ apiGetBytes: (path: string) => mockGetBytes(path) }));
jest.mock('expo-file-system', () => {
  const join = (parts: (string | { uri: string })[]) => parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');
  class Entry {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
  }
  class File extends Entry {
    get exists() {
      return mockFiles.has(this.uri);
    }
    create() {}
    write() {
      mockFiles.add(this.uri);
    }
  }
  class Directory extends Entry {
    get exists() {
      return [...mockFiles].some((file) => file.startsWith(`${this.uri}/`));
    }
    create() {}
    delete() {
      [...mockFiles].filter((file) => file.startsWith(`${this.uri}/`)).forEach((file) => mockFiles.delete(file));
    }
  }
  return { File, Directory, Paths: { document: { uri: 'file:///documentos' }, cache: { uri: 'file:///cache' } } };
});

const failure = (status: number, retryAfterMs?: number) => new ApiRequestError({ kind: 'http', status, retryAfterMs });

beforeEach(() => {
  mockFiles.clear();
  mockGetBytes.mockReset();
  mockGetBytes.mockResolvedValue(new Uint8Array([1]));
});

describe('imagens do conteúdo', () => {
  it('baixa uma vez e reaproveita o arquivo guardado', async () => {
    await expect(fetchAsset('a1', 'exam')).resolves.toBe('file:///documentos/content-assets/a1');
    await expect(fetchAsset('a1', 'exam')).resolves.toBe('file:///documentos/content-assets/a1');

    expect(mockGetBytes).toHaveBeenCalledTimes(1);
    expect(mockGetBytes).toHaveBeenCalledWith('/v1/content-assets/a1');
  });

  it('404 é imagem retirada, e não falha', async () => {
    mockGetBytes.mockRejectedValue(failure(404));

    await expect(fetchAsset('a1', 'cache')).resolves.toBeNull();
    expect(mockFiles.size).toBe(0);
  });

  it('baixa as repetidas uma vez só e informa o andamento', async () => {
    const progress = jest.fn();

    await downloadAssets(['a1', 'a2', 'a1'], 'exam', progress);

    expect(mockGetBytes).toHaveBeenCalledTimes(2);
    expect(progress).toHaveBeenLastCalledWith(2, 2);
  });

  it('espera e repete no limite de requisições', async () => {
    mockGetBytes.mockRejectedValueOnce(failure(429, 1));

    await downloadAssets(['a1'], 'exam', () => undefined);

    expect(mockGetBytes).toHaveBeenCalledTimes(2);
    expect(mockFiles.size).toBe(1);
  });

  it('falha o conjunto quando uma não pode ser baixada', async () => {
    mockGetBytes.mockRejectedValue(failure(400));

    await expect(downloadAssets(['a1'], 'exam', () => undefined)).rejects.toThrow(ApiRequestError);
  });

  it('apaga só as do simulado quando ele termina', async () => {
    await fetchAsset('a1', 'exam');
    await fetchAsset('a2', 'cache');

    clearExamAssets();

    expect([...mockFiles]).toEqual(['file:///cache/content-assets/a2']);
  });
});
