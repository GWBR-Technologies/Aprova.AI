import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { PermanentPushError, TransientPushError } from '../../src/application/ports/push.port.ts';
import { expoPush } from '../../src/infrastructure/push/expo.push.adapter.ts';

import type { PushNotice } from '@contracts/events/push-notice.event.ts';

// Servidor falso local no lugar do Expo: nenhum aviso sai da máquina.
type Message = { to: string; data: PushNotice; channelId?: string };
let server: Server;
let url: string;
let requests: { authorization?: string; messages: Message[] }[] = [];
let respond: (messages: Message[]) => { status?: number; body: unknown; hang?: boolean };

const ok = (messages: Message[]) => ({ body: { data: messages.map(() => ({ status: 'ok', id: 'recibo' })) } });

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      const messages = JSON.parse(raw) as Message[];
      requests.push({ authorization: req.headers.authorization, messages });
      const { status = 200, body, hang } = respond(messages);
      if (hang) return;
      res.statusCode = status;
      res.end(typeof body === 'string' ? body : JSON.stringify(body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/push`;
});

afterAll(() => {
  server.closeAllConnections();
  return new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => {
  requests = [];
  respond = ok;
});

const notice: PushNotice = { type: 'EssayCorrected', aggregateId: 'a1', correlationId: 'c1' };
const token = (n: number) => `ExponentPushToken[t${n}]`;
const push = (extra: { accessToken?: string; timeoutMs?: number } = {}) => expoPush({ timeoutMs: 2_000, url, ...extra });

describe('adaptador de push do Expo', () => {
  it('envia só o aviso como dado, com o canal da redação', async () => {
    await expect(push().send([token(1)], notice)).resolves.toEqual(['sent']);

    expect(requests[0]?.authorization).toBeUndefined();
    expect(requests[0]?.messages).toEqual([
      { to: token(1), title: expect.any(String), body: expect.any(String), channelId: 'essay', data: notice, collapseId: 'a1', tag: 'a1' },
    ]);
  });

  it('usa o canal padrão no simulado e envia o token de acesso quando configurado', async () => {
    await push({ accessToken: 'segredo-de-teste' }).send([token(1)], { ...notice, type: 'MockExamProcessed' });

    expect(requests[0]?.authorization).toBe('Bearer segredo-de-teste');
    expect(requests[0]?.messages[0]).not.toHaveProperty('channelId');
  });

  it('traduz o resultado de cada aparelho, na ordem dos tokens', async () => {
    const error = (code: string) => ({ status: 'error', message: `"${token(0)}" recusado`, details: { error: code } });
    respond = () => ({ body: { data: [{ status: 'ok', id: 'r' }, error('DeviceNotRegistered'), error('MessageRateExceeded'), error('InvalidCredentials')] } });

    await expect(push().send([1, 2, 3, 4].map(token), notice)).resolves.toEqual(['sent', 'invalid-token', 'retry', 'rejected']);
  });

  it('divide os envios em lotes de até 100', async () => {
    const outcomes = await push().send(Array.from({ length: 205 }, (_, i) => token(i)), notice);

    expect(outcomes).toHaveLength(205);
    expect(requests.map((r) => r.messages.length)).toEqual([100, 100, 5]);
  });

  it('separa falha transitória de permanente e não repassa o corpo, que cita o token', async () => {
    for (const [status, type] of [[429, TransientPushError], [503, TransientPushError], [400, PermanentPushError], [401, PermanentPushError]] as const) {
      respond = () => ({ status, body: { errors: [{ code: 'X', message: token(1) }] } });
      const failure = await push().send([token(1)], notice).catch((err: unknown) => err);
      expect(failure).toBeInstanceOf(type);
      expect(String(failure)).toContain(String(status));
      expect(String(failure)).not.toContain(token(1));
    }
  });

  it('trata resposta fora do formato, tempo limite e queda de conexão como transitórios', async () => {
    respond = () => ({ body: { data: [] } });
    await expect(push().send([token(1)], notice)).rejects.toBeInstanceOf(TransientPushError);
    respond = () => ({ body: '<html>' });
    await expect(push().send([token(1)], notice)).rejects.toBeInstanceOf(TransientPushError);
    respond = () => ({ body: null, hang: true });
    await expect(push({ timeoutMs: 100 }).send([token(1)], notice)).rejects.toBeInstanceOf(TransientPushError);
    await expect(expoPush({ timeoutMs: 500, url: 'http://127.0.0.1:1/' }).send([token(1)], notice)).rejects.toBeInstanceOf(TransientPushError);
  });
});
