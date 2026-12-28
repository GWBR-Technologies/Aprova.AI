import { submitEssay } from './submit-essay.command';

const mockKeep = jest.fn();
const mockDelete = jest.fn();
const mockEnqueue = jest.fn();

jest.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));
jest.mock('@/core/storage/essay-photos', () => ({
  keepPhotos: (...args: unknown[]) => mockKeep(...args),
  deletePhotos: (uris: string[]) => mockDelete(uris),
}));
jest.mock('@/core/outbox/instance', () => ({ enqueueCommand: (input: unknown) => mockEnqueue(input) }));

beforeEach(() => {
  jest.clearAllMocks();
  mockKeep.mockResolvedValue(['file:///documentos/pagina-1.jpg']);
  mockEnqueue.mockResolvedValue(undefined);
});

const submit = () => submitEssay('u1', { themeId: 't1', photos: ['file:///cache/foto.jpg'] });

describe('submitEssay', () => {
  it('grava no outbox as cópias guardadas fora do cache', async () => {
    await submit();

    expect(mockKeep).toHaveBeenCalledWith('u1', 'id', ['file:///cache/foto.jpg']);
    expect(mockEnqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u1',
        route: 'submit-essay',
        resourceId: 'id',
        command: expect.objectContaining({
          payload: { essayId: 'id', themeId: 't1', pageCount: 1, photos: ['file:///documentos/pagina-1.jpg'] },
        }),
      }),
    );
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('se o outbox não grava, apaga as cópias e repassa a falha', async () => {
    mockEnqueue.mockRejectedValue(new Error('disco cheio'));

    await expect(submit()).rejects.toThrow('disco cheio');

    expect(mockDelete).toHaveBeenCalledWith(['file:///documentos/pagina-1.jpg']);
  });
});
