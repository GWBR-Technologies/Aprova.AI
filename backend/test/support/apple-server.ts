import { generateKeyPairSync } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { jwtVerify } from 'jose';

import { appleAccessRevocation } from '../../src/infrastructure/auth/apple.access-revocation.adapter.ts';

const CLIENT = { clientId: 'com.exemplo.app', teamId: 'EQUIPE1234', keyId: 'CHAVE12345' };
type Reply = { status: number; body: string } | 'hang';

/**
 * Servidor local no lugar da Apple, no formato da documentação (conferida em 28/12/2026): nenhuma chamada
 * sai da máquina. Confere a assinatura do segredo e aceita cada código uma vez. `setReply` troca a resposta.
 */
export async function startApple() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const codes = new Set(['codigo']);
  const revoked: string[] = [];
  let reply: Reply | null = null;

  const error = (code: string): Reply => ({ status: 400, body: JSON.stringify({ error: code }) });
  async function answer(url: string | undefined, form: URLSearchParams): Promise<Reply> {
    if (reply) return reply;
    const verified = await jwtVerify(form.get('client_secret') ?? '', publicKey, {
      algorithms: ['ES256'],
      issuer: CLIENT.teamId,
      subject: CLIENT.clientId,
      audience: 'https://appleid.apple.com',
      requiredClaims: ['iat', 'exp'],
    }).catch(() => null);
    if (verified?.protectedHeader.kid !== CLIENT.keyId || form.get('client_id') !== CLIENT.clientId) return error('invalid_client');
    if (url === '/auth/token' && form.get('grant_type') === 'authorization_code') {
      const code = form.get('code') ?? '';
      if (!codes.delete(code)) return error('invalid_grant');
      return { status: 200, body: JSON.stringify({ access_token: 'acesso', token_type: 'Bearer', expires_in: 3600, refresh_token: `token-de-${code}`, id_token: 'x' }) };
    }
    if (url === '/auth/revoke' && form.get('token_type_hint') === 'refresh_token') {
      revoked.push(form.get('token') ?? '');
      return { status: 200, body: '' };
    }
    return error('invalid_request');
  }

  const server = createServer((req, res) => {
    void (async () => {
      let body = '';
      for await (const chunk of req) body += String(chunk);
      const form = req.headers['content-type']?.startsWith('application/x-www-form-urlencoded') ? new URLSearchParams(body) : new URLSearchParams();
      const response = await answer(req.url, form);
      if (response === 'hang') return;
      res.statusCode = response.status;
      res.end(response.body);
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    revoked,
    setReply: (value: Reply | null) => (reply = value),
    provider: (config: { keyId?: string; timeoutMs?: number } = {}) =>
      appleAccessRevocation({ ...CLIENT, privateKey, timeoutMs: 2_000, now: () => new Date(), url, ...config }),
    close() {
      server.closeAllConnections();
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
