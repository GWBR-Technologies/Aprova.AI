import type { Notification, NotificationHandler } from 'expo-notifications';

const mockSetHandler = jest.fn<void, [NotificationHandler]>();

jest.mock('expo-notifications', () => ({ setNotificationHandler: (next: NotificationHandler) => mockSetHandler(next) }));
jest.mock('./push-registration', () => ({ canOfferPush: async () => false, registerDevice: async () => false }));

const notification = (data: Record<string, unknown>) => ({ request: { content: { data } } }) as unknown as Notification;

describe('aviso com o app aberto', () => {
  let handler: NotificationHandler;

  // O tratamento é registrado quando o módulo é carregado.
  beforeAll(() => {
    jest.requireActual<typeof import('./push-listeners')>('./push-listeners');
    [[handler]] = mockSetHandler.mock.calls;
  });

  it('mostra o lembrete que o aluno ligou', async () => {
    await expect(handler.handleNotification(notification({ local: true }))).resolves.toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    });
  });

  it('não repete em banner o aviso do servidor, que a tela já anuncia', async () => {
    await expect(handler.handleNotification(notification({ essayId: 'e1' }))).resolves.toEqual({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    });
  });
});
