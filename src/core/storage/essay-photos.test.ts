import { deleteAllPhotos, deletePhotos, keepPhotos } from './essay-photos';

// Sistema de arquivos de mentira: o conjunto guarda o endereço do que existe.
const mockFiles = new Set<string>();

jest.mock('expo-file-system', () => {
  const join = (parts: (string | { uri: string })[]) => parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
    async copy(destination: { uri: string }) {
      if (!this.exists) throw new Error('arquivo não existe');
      mockFiles.add(destination.uri);
    }
  }
  class Directory {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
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

const folder = 'file:///documentos/essay-photos/u1/c1';

beforeEach(() => {
  mockFiles.clear();
  mockFiles.add('file:///cache/Camera/a.jpg');
  mockFiles.add('file:///cache/Camera/b.jpg');
});

describe('fotos da redação no aparelho', () => {
  it('copia para fora do cache, na ordem das páginas, sem mexer nas originais', async () => {
    const kept = await keepPhotos('u1', 'c1', ['file:///cache/Camera/b.jpg', 'file:///cache/Camera/a.jpg']);

    expect(kept).toEqual([`${folder}/pagina-1.jpg`, `${folder}/pagina-2.jpg`]);
    expect(mockFiles).toContain('file:///cache/Camera/a.jpg');
  });

  it('se uma cópia falha, não sobra nenhuma', async () => {
    await expect(keepPhotos('u1', 'c1', ['file:///cache/Camera/a.jpg', 'file:///cache/Camera/sumiu.jpg'])).rejects.toThrow();

    expect([...mockFiles].filter((file) => file.startsWith(folder))).toEqual([]);
  });

  it('apaga o que existe e ignora o que já sumiu', () => {
    deletePhotos(['file:///cache/Camera/a.jpg', 'file:///cache/Camera/sumiu.jpg']);

    expect([...mockFiles]).toEqual(['file:///cache/Camera/b.jpg']);
  });

  it('na exclusão, apaga as guardadas do aluno e as do cache da câmera, não as de outro aluno', async () => {
    await keepPhotos('u1', 'c1', ['file:///cache/Camera/a.jpg']);
    await keepPhotos('u2', 'c9', ['file:///cache/Camera/b.jpg']);

    deleteAllPhotos('u1');

    expect([...mockFiles]).toEqual(['file:///documentos/essay-photos/u2/c9/pagina-1.jpg']);
  });
});
