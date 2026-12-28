import { deliverCommand, pendingPayloads } from './commands';
import type { OutboxState } from './outbox';

let mockListener: (state: OutboxState) => void = () => undefined;
let mockStates: OutboxState[] = [];
const mockDiscard = jest.fn(async (_commandId: string) => undefined);
const mockList = jest.fn<Promise<unknown[]>, [string]>();

jest.mock('expo-crypto', () => ({ randomUUID: () => 'c1' }));
jest.mock('./instance', () => ({
  observeOutbox: (_commandId: string, callback: (state: OutboxState) => void) => {
    mockListener = callback;
    return () => undefined;
  },
  enqueueCommand: async () => {
    mockStates.forEach((state) => mockListener(state));
  },
  discardCommand: (commandId: string) => mockDiscard(commandId),
  listOutbox: (userId: string) => mockList(userId),
}));

beforeEach(() => mockDiscard.mockClear());

describe('deliverCommand', () => {
  it.each([
    [['queued-locally', 'sending', 'received'], 'received'],
    [['queued-locally', 'sending', 'queued-locally'], 'queued'],
  ] as const)('estados %j resultam em %s e o comando continua guardado', async (sequence, expected) => {
    mockStates = [...sequence];
    await expect(deliverCommand('u1', 'r', {})).resolves.toBe(expected);
    expect(mockDiscard).not.toHaveBeenCalled();
  });

  it('a recusa definitiva tira o comando da fila', async () => {
    mockStates = ['queued-locally', 'sending', 'failed'];
    await expect(deliverCommand('u1', 'r', {})).resolves.toBe('failed');
    expect(mockDiscard).toHaveBeenCalledWith('c1');
  });

  it('sem resposta a tempo, o comando fica na fila', async () => {
    mockStates = ['queued-locally'];
    await expect(deliverCommand('u1', 'r', {}, 5)).resolves.toBe('queued');
  });
});

describe('pendingPayloads', () => {
  it('devolve só o conteúdo ainda não confirmado da rota, do mais antigo ao mais novo', async () => {
    const row = (route: string, state: OutboxState, createdAt: number, payload: unknown) => ({
      route,
      state,
      createdAt,
      body: payload === null ? null : JSON.stringify({ payload }),
    });
    mockList.mockResolvedValue([
      row('a', 'queued-locally', 3, 'terceiro'),
      row('a', 'sending', 2, 'segundo'),
      row('a', 'received', 1, null),
      row('b', 'queued-locally', 1, 'outra rota'),
      row('a', 'failed', 1, 'recusado'),
    ]);

    await expect(pendingPayloads('u1', 'a')).resolves.toEqual(['segundo', 'terceiro']);
    await expect(pendingPayloads('u1', 'a', ['queued-locally'])).resolves.toEqual(['terceiro']);
  });
});
