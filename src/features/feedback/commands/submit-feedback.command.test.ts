import { submitFeedback } from './submit-feedback.command';

const mockDeliver = jest.fn(async (_userId: string, _route: string, _payload: unknown) => 'received' as const);
const mockRevision = jest.fn(async () => 7);

jest.mock('@/core/outbox/commands', () => ({
  deliverCommand: (userId: string, route: string, payload: unknown) => mockDeliver(userId, route, payload),
}));
jest.mock('@/core/content/instance', () => ({ library: { revision: () => mockRevision() } }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.2.0' } } }));

const question = { questionId: 'q-1', answerKeyVersion: 2, selectedOption: 'B' as const };

describe('submitFeedback', () => {
  beforeEach(() => jest.clearAllMocks());

  it('manda o relato com a questão, a revisão do acervo, a versão do app e o sistema', async () => {
    await submitFeedback('u1', { reason: 'answer_key', message: '  ', question, screen: 'practice' });

    expect(mockDeliver).toHaveBeenCalledWith('u1', 'submit-feedback', {
      reason: 'answer_key',
      message: null,
      question,
      context: {
        screen: 'practice',
        contentRevision: 7,
        appVersion: '1.2.0',
        platform: expect.stringMatching(/^(ios|android)$/),
        osVersion: expect.any(String),
      },
    });
  });

  it('o relato sem questão vai como "outro", com o texto sem espaços nas pontas', async () => {
    await submitFeedback('u1', { reason: 'text', message: ' Não abre. ', question: null, screen: 'settings' });

    expect(mockDeliver).toHaveBeenCalledWith(
      'u1',
      'submit-feedback',
      expect.objectContaining({ reason: 'other', message: 'Não abre.', question: null }),
    );
  });

  it('sem acervo legível, segue com a revisão zero', async () => {
    mockRevision.mockRejectedValueOnce(new Error('sem banco'));

    await submitFeedback('u1', { reason: 'image', message: '', question, screen: 'review' });

    expect(mockDeliver.mock.calls[0]?.[2]).toMatchObject({ context: { contentRevision: 0 } });
  });
});
