import { randomUUID } from 'node:crypto';

import pino from 'pino';
import { describe, expect, it } from 'vitest';

import { makeLoginHandler } from '../../src/application/auth/login.handler.ts';
import { makeRefreshHandler } from '../../src/application/auth/refresh.handler.ts';
import { makeCreateEssayUploadHandler } from '../../src/application/commands/create-essay-upload.handler.ts';
import { makeRegisterPushTokenHandler } from '../../src/application/commands/register-push-token.handler.ts';
import { makeRequestAccountDeletionHandler } from '../../src/application/commands/request-account-deletion.handler.ts';
import { makeSubmitEssayHandler } from '../../src/application/commands/submit-essay.handler.ts';
import { AccountDeleting, Unauthenticated } from '../../src/application/errors.ts';
import { type AccessRevocationPort, AccessRevocationRejected } from '../../src/application/ports/access-revocation.port.ts';
import { deletionCommand, fakeRevocation } from '../support/account-deletion.ts';
import { memoryEssayImages } from '../support/essay-images.ts';
import { memoryStore, TEST_ESSAY_RULES } from '../support/memory-store.ts';

import type { IdentityProvider } from '@contracts/auth/auth.ts';

const NOW = new Date('2026-10-31T12:00:00Z');

async function setup(provider: IdentityProvider = 'google', revocation: AccessRevocationPort | null = null) {
  const store = memoryStore(() => NOW);
  const deps = { uow: store.uow, now: () => NOW, newId: randomUUID };
  const accessTokens = { issue: async (userId: string) => ({ token: userId, expiresAt: NOW }), verify: async () => null };
  const authDeps = { ...deps, accessTokens, refreshTtlMs: 60_000, identity: { verify: async (_: IdentityProvider, idToken: string) => idToken } };
  const login = (idToken = 'aluno') => makeLoginHandler(authDeps)({ provider, idToken });
  const session = await login();
  return { store, deps, login, session, userId: session.accessToken, refresh: makeRefreshHandler(authDeps), request: makeRequestAccountDeletionHandler({ ...deps, logger: pino({ level: 'silent' }), revocation }) };
}

describe('RequestAccountDeletion', () => {
  it('responde 202, encerra todas as sessões, remove os aparelhos e publica o evento', async () => {
    const { store, deps, login, session, userId, refresh, request } = await setup();
    const otherDevice = await login();
    const register = makeRegisterPushTokenHandler(deps);
    await register(userId, { commandId: randomUUID(), issuedAt: NOW.toISOString(), payload: { token: 'aparelho' } });
    const commandId = randomUUID();

    const { accepted, replayed } = await request(userId, deletionCommand(commandId));

    expect({ accepted, replayed }).toEqual({ accepted: { commandId, status: 'accepted', receivedAt: NOW.toISOString() }, replayed: false });
    expect(store.state.refreshTokens.every((t) => t.revokedAt)).toBe(true);
    for (const { refreshToken } of [session, otherDevice]) await expect(refresh({ refreshToken })).rejects.toBeInstanceOf(AccountDeleting);
    expect(store.state.pushTokens.size).toBe(0);
    expect(store.state.outbox.map((r) => r.message)).toEqual([
      expect.objectContaining({ type: 'AccountDeletionRequested', aggregateId: userId, correlationId: commandId, payload: { userId } }),
    ]);
  });

  it('um reenvio devolve o mesmo 202 sem publicar de novo, mesmo com outro commandId', async () => {
    const { store, userId, request } = await setup();
    await request(userId, deletionCommand(randomUUID()));
    const again = await request(userId, deletionCommand(randomUUID()));

    expect(again).toMatchObject({ replayed: true, accepted: { status: 'accepted', receivedAt: NOW.toISOString() } });
    expect(store.state.outbox).toHaveLength(1);
  });

  it('recusa um usuário que nunca existiu', async () => {
    const { request } = await setup();
    await expect(request(randomUUID(), deletionCommand(randomUUID()))).rejects.toBeInstanceOf(Unauthenticated);
  });

  it('em exclusão, nenhum comando, envio de foto, renovação ou login é aceito', async () => {
    const { store, deps, login, userId, refresh, request } = await setup();
    const { images } = memoryEssayImages();
    store.setPlan(userId, 'PREMIUM');
    store.acceptAi(userId);
    const themeId = store.addTheme();
    await request(userId, deletionCommand(randomUUID()));
    // Uma renovação simultânea ao pedido pode deixar para trás um token que ninguém revogou.
    const stray = await store.uow.run((tx) => tx.refreshTokens.create(userId, randomUUID(), new Date(NOW.getTime() + 60_000)));

    const register = makeRegisterPushTokenHandler(deps);
    const submit = makeSubmitEssayHandler({ ...deps, images, rules: TEST_ESSAY_RULES, maxImageBytes: 100 });
    const upload = makeCreateEssayUploadHandler({ ...deps, images, rules: TEST_ESSAY_RULES, ttlMs: 60_000 });
    const envelope = { commandId: randomUUID(), issuedAt: NOW.toISOString() };
    const essayId = randomUUID();

    await expect(register(userId, { ...envelope, payload: { token: 'aparelho' } })).rejects.toBeInstanceOf(Unauthenticated);
    await expect(submit(userId, { ...envelope, payload: { essayId, themeId, pageCount: 1 } })).rejects.toBeInstanceOf(Unauthenticated);
    await expect(upload(userId, { essayId, page: 1, sizeBytes: 10 })).rejects.toBeInstanceOf(Unauthenticated);
    await expect(refresh({ refreshToken: stray })).rejects.toBeInstanceOf(AccountDeleting);
    // Quem não tem um token da conta não descobre nada.
    await expect(refresh({ refreshToken: 'desconhecido' })).rejects.toBeInstanceOf(Unauthenticated);
    await expect(login()).rejects.toBeInstanceOf(AccountDeleting);
    expect(store.state.pushTokens.size).toBe(0);
    expect(store.state.essays.size).toBe(0);
  });

  it('com a chave da Apple, troca o código no pedido e guarda o token, uma vez só', async () => {
    const revocation = fakeRevocation();
    const { store, userId, request } = await setup('apple', revocation.port);
    const command = deletionCommand(randomUUID(), { appleAuthorizationCode: 'codigo' });
    await request(userId, command);
    expect((await request(userId, command)).replayed).toBe(true);

    expect(revocation.usedCodes).toEqual(['codigo']);
    expect(store.state.deletions.get(userId)?.revocation).toEqual({ token: 'token-de-codigo' });
    expect(JSON.stringify(store.state.outbox)).not.toContain('codigo');
  });

  it('com a Apple fora do ar o código fica para o Worker, e recusado é descartado; a exclusão segue', async () => {
    const failing = (err: Error): AccessRevocationPort => ({ exchange: () => Promise.reject(err), revoke: () => Promise.reject(err) });
    for (const [err, expected] of [[new Error('fora do ar'), { authorizationCode: 'codigo' }], [new AccessRevocationRejected('usado'), null]] as const) {
      const { store, userId, request } = await setup('apple', failing(err));
      await request(userId, deletionCommand(randomUUID(), { appleAuthorizationCode: 'codigo' }));
      expect(store.state.deletions.get(userId)?.revocation).toEqual(expected);
      expect(store.state.outbox).toHaveLength(1);
    }
  });

  it('em dois envios ao mesmo tempo, o token obtido não se perde', async () => {
    const { port } = fakeRevocation();
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    // O primeiro envio troca o código, mas só recebe o token depois de o segundo ter pedido a exclusão.
    const slow: AccessRevocationPort = {
      ...port,
      exchange: async (code) => {
        const token = await port.exchange(code);
        await held;
        return token;
      },
    };
    const { store, userId, request } = await setup('apple', slow);
    const command = deletionCommand(randomUUID(), { appleAuthorizationCode: 'codigo' });
    const first = request(userId, command);
    await request(userId, command);
    release();
    expect((await first).replayed).toBe(true);
    expect(store.state.deletions.get(userId)?.revocation).toEqual({ token: 'token-de-codigo' });
  });

  it.each([
    { provider: 'apple' as const, code: 'codigo', expected: { authorizationCode: 'codigo' } },
    { provider: 'apple' as const, code: undefined, expected: null },
    { provider: 'google' as const, code: 'codigo', expected: null },
  ])('guarda o código só para conta da Apple: $provider, $code', async ({ provider, code, expected }) => {
    const { store, userId, request } = await setup(provider);
    await request(userId, deletionCommand(randomUUID(), { appleAuthorizationCode: code }));

    expect(store.state.deletions.get(userId)?.revocation).toEqual(expected);
    // O código nunca passa pelo outbox, que vai para o Redis.
    expect(JSON.stringify(store.state.outbox)).not.toContain('codigo');
  });
});
