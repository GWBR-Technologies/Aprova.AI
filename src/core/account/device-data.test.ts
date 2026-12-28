import { wipeDeviceData } from './device-data';

const mockDiscardAll = jest.fn();
const mockForgetGoogle = jest.fn();
const mockDeletePhotos = jest.fn();
const mockClearAttempt = jest.fn();
const mockClearAssets = jest.fn();

jest.mock('@/core/content/assets', () => ({ clearExamAssets: () => mockClearAssets() }));
jest.mock('@/core/storage/mock-attempt', () => ({ clearAttempt: (userId: string) => mockClearAttempt(userId) }));
jest.mock('@/core/storage/essay-photos', () => ({ deleteAllPhotos: (userId: string) => mockDeletePhotos(userId) }));
jest.mock('@/core/outbox/instance', () => ({ discardAllCommands: (userId: string) => mockDiscardAll(userId) }));
jest.mock('@/core/api/provider-sign-in', () => ({ forgetGoogleAccount: () => mockForgetGoogle() }));

describe('wipeDeviceData', () => {
  it('descarta a fila, as fotos e o simulado do aluno e esquece a conta Google, mesmo se um passo falhar', async () => {
    mockDiscardAll.mockRejectedValue(new Error('banco'));
    mockForgetGoogle.mockRejectedValue(new Error('sdk'));

    await expect(wipeDeviceData('u1')).resolves.toBeUndefined();

    expect(mockDiscardAll).toHaveBeenCalledWith('u1');
    expect(mockDeletePhotos).toHaveBeenCalledWith('u1');
    expect(mockClearAttempt).toHaveBeenCalledWith('u1');
    expect(mockClearAssets).toHaveBeenCalled();
    expect(mockForgetGoogle).toHaveBeenCalled();
  });
});
