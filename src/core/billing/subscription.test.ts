import { manageSubscriptionUrl, requestEntitlementsRefresh } from './subscription';

const mockEnqueue = jest.fn(async (_input: unknown) => undefined);

jest.mock('../outbox/instance', () => ({ enqueueCommand: (input: unknown) => mockEnqueue(input) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'command-1' }));

describe('assinatura', () => {
  it('pede a leitura da assinatura pelo outbox, sem dados', async () => {
    await requestEntitlementsRefresh('u1');

    expect(mockEnqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u1',
        route: 'refresh-entitlements',
        command: expect.objectContaining({ commandId: 'command-1', payload: {} }),
      }),
    );
  });

  it('gerencia na loja onde a assinatura foi feita', () => {
    expect(manageSubscriptionUrl('APP_STORE')).toBe('https://apps.apple.com/account/subscriptions');
    expect(manageSubscriptionUrl('PLAY_STORE')).toContain('package=com.gwbrtechnologies.aprovaai');
    expect(manageSubscriptionUrl()).toMatch(/^https:\/\/(apps\.apple|play\.google)\.com\//);
  });
});
