import { wipeDeviceData } from './device-data';

const mockDiscardAll = jest.fn();
const mockForgetGoogle = jest.fn();
const mockDeletePhotos = jest.fn();
const mockClearAttempt = jest.fn();
const mockClearAssets = jest.fn();
const mockCancelNotifications = jest.fn();
const mockClearCopies = jest.fn();
const mockSaveTimerAlert = jest.fn(async (_userId: string, _enabled: boolean) => undefined);
const mockDisconnectStore = jest.fn();

jest.mock('@/core/billing/store', () => ({ disconnectStore: () => mockDisconnectStore() }));
const mockForgetOnboarding = jest.fn(async (_userId: string) => undefined);
jest.mock('@/core/storage/first-access', () => ({ forgetOnboardingOffer: (userId: string) => mockForgetOnboarding(userId) }));

jest.mock('@/core/reminders/notifications', () => ({ cancelLocalNotifications: () => mockCancelNotifications() }));
jest.mock('@/core/reminders/timer-alert', () => ({
  saveTimerAlertEnabled: (userId: string, enabled: boolean) => mockSaveTimerAlert(userId, enabled),
}));

jest.mock('@/core/storage/view-copy', () => ({ clearViewCopies: (userId: string) => mockClearCopies(userId) }));
jest.mock('@/core/content/assets', () => ({ clearExamAssets: () => mockClearAssets() }));
jest.mock('@/core/storage/mock-attempt', () => ({ clearAttempt: (userId: string) => mockClearAttempt(userId) }));
jest.mock('@/core/storage/essay-photos', () => ({ deleteAllPhotos: (userId: string) => mockDeletePhotos(userId) }));
jest.mock('@/core/outbox/instance', () => ({ discardAllCommands: (userId: string) => mockDiscardAll(userId) }));
jest.mock('@/core/api/provider-sign-in', () => ({ forgetGoogleAccount: () => mockForgetGoogle() }));

describe('wipeDeviceData', () => {
  it('descarta a fila, as fotos, o simulado e os avisos do aluno e sai da conta Google e da loja, mesmo se um passo falhar', async () => {
    mockDiscardAll.mockRejectedValue(new Error('banco'));
    mockCancelNotifications.mockRejectedValue(new Error('sistema'));
    mockForgetGoogle.mockRejectedValue(new Error('sdk'));
    mockDisconnectStore.mockRejectedValue(new Error('loja'));

    await expect(wipeDeviceData('u1')).resolves.toBeUndefined();

    expect(mockDiscardAll).toHaveBeenCalledWith('u1');
    expect(mockDeletePhotos).toHaveBeenCalledWith('u1');
    expect(mockClearAttempt).toHaveBeenCalledWith('u1');
    expect(mockClearAssets).toHaveBeenCalled();
    expect(mockClearCopies).toHaveBeenCalledWith('u1');
    expect(mockCancelNotifications).toHaveBeenCalled();
    expect(mockSaveTimerAlert).toHaveBeenCalledWith('u1', false);
    expect(mockForgetGoogle).toHaveBeenCalled();
    expect(mockDisconnectStore).toHaveBeenCalled();
    expect(mockForgetOnboarding).toHaveBeenCalledWith('u1');
  });
});
