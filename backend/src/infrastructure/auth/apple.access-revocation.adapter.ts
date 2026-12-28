import type { KeyObject } from 'node:crypto';

import { SignJWT } from 'jose';
import { z } from 'zod';

import { type AccessRevocationPort, AccessRevocationRejected } from '../../application/ports/access-revocation.port.ts';

type Config = {
  /** Identificador do app, o mesmo que emitiu o código. */
  clientId: string;
  teamId: string;
  keyId: string;
  /** Chave .p8 do Sign in with Apple, P-256. */
  privateKey: KeyObject;
  timeoutMs: number;
  now: () => Date;
  /** Permite apontar para um servidor falso nos testes. */
  url?: string;
};

const APPLE_URL = 'https://appleid.apple.com';
const CLIENT_SECRET_TTL_SECONDS = 5 * 60;
// O código ou o token não vale, já foi usado ou o aluno já tirou o acesso (TN3107): repetir não adianta.
const REJECTIONS = ['invalid_grant', 'invalid_request'];

const tokenSchema = z.object({ refresh_token: z.string().min(1) });
const errorSchema = z.object({ error: z.string().regex(/^[a-z_]{1,40}$/) });

/**
 * API REST do Sign in with Apple, com o fetch nativo. As mensagens de erro só têm o status e o código de
 * erro da Apple: o corpo da resposta, que traz tokens, nunca é repassado.
 */
export function appleAccessRevocation(config: Config): AccessRevocationPort {
  /** Segredo de curta duração, assinado com a chave da equipe. */
  const clientSecret = () => {
    const issuedAt = Math.floor(config.now().getTime() / 1000);
    return new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: config.keyId })
      .setIssuer(config.teamId)
      .setSubject(config.clientId)
      .setAudience(APPLE_URL)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + CLIENT_SECRET_TTL_SECONDS)
      .sign(config.privateKey);
  };

  async function call(path: string, fields: Record<string, string>): Promise<unknown> {
    const form = new URLSearchParams({ client_id: config.clientId, client_secret: await clientSecret(), ...fields });
    let status: number;
    let body: unknown;
    try {
      const response = await fetch(`${config.url ?? APPLE_URL}${path}`, { method: 'POST', body: form, signal: AbortSignal.timeout(config.timeoutMs) });
      status = response.status;
      // A revogação aceita responde sem corpo.
      body = await response.json().catch(() => null);
    } catch {
      throw new Error('Apple: tempo limite ou falha de conexão');
    }
    if (status === 200) return body;
    const reason = errorSchema.safeParse(body).data?.error;
    const message = `Apple: status ${status}${reason ? `, ${reason}` : ''}`;
    if (status === 400 && reason && REJECTIONS.includes(reason)) throw new AccessRevocationRejected(message);
    throw new Error(message);
  }

  return {
    async exchange(authorizationCode) {
      const parsed = tokenSchema.safeParse(await call('/auth/token', { grant_type: 'authorization_code', code: authorizationCode }));
      if (!parsed.success) throw new Error('Apple: resposta fora do formato esperado');
      return parsed.data.refresh_token;
    },

    async revoke(token) {
      await call('/auth/revoke', { token, token_type_hint: 'refresh_token' });
    },
  };
}
