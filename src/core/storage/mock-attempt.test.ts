import { clearAttempt, loadAttempt, saveProgress, startAttempt, type MockAttemptSheet } from './mock-attempt';

const mockFiles = new Map<string, string>();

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
    write(text: string) {
      mockFiles.set(this.uri, text);
    }
    async text() {
      const found = mockFiles.get(this.uri);
      if (found === undefined) throw new Error('arquivo não existe');
      return found;
    }
  }
  class Directory extends Entry {
    get exists() {
      return [...mockFiles.keys()].some((file) => file.startsWith(`${this.uri}/`));
    }
    create() {}
    delete() {
      [...mockFiles.keys()].filter((file) => file.startsWith(`${this.uri}/`)).forEach((file) => mockFiles.delete(file));
    }
  }
  return { File, Directory, Paths: { document: { uri: 'file:///documentos' }, cache: { uri: 'file:///cache' } } };
});

const sheet: MockAttemptSheet = {
  mockExamId: 'm1',
  paper: {
    paperId: 'p1',
    exam: 'enem',
    year: 2000,
    application: 'regular',
    stage: '1º dia',
    durationMinutes: 60,
    questionCount: 0,
    version: 1,
  },
  questions: [],
  foreignLanguage: null,
  startedAt: '2026-10-31T12:00:00.000Z',
};

beforeEach(() => mockFiles.clear());

describe('simulado em andamento', () => {
  it('começa em branco e guarda as respostas', async () => {
    startAttempt('u1', sheet);
    await expect(loadAttempt('u1')).resolves.toEqual({ ...sheet, answers: {}, index: 0 });

    saveProgress('u1', { answers: { q1: 'B' }, index: 3 });

    await expect(loadAttempt('u1')).resolves.toEqual({ ...sheet, answers: { q1: 'B' }, index: 3 });
  });

  it('é de um aluno só e some quando é apagado', async () => {
    startAttempt('u1', sheet);
    await expect(loadAttempt('u2')).resolves.toBeNull();

    clearAttempt('u1');

    await expect(loadAttempt('u1')).resolves.toBeNull();
  });

  it('descarta um arquivo ilegível', async () => {
    startAttempt('u1', sheet);
    mockFiles.set('file:///documentos/mock-exam/u1/respostas.json', '{');

    await expect(loadAttempt('u1')).resolves.toBeNull();
    expect(mockFiles.size).toBe(0);
  });
});
