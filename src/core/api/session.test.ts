import { ApiRequestError } from './errors';
import { createSession, subjectOf } from './session';
import type { StoredSession, TokenStorage } from '../storage/token-storage';

function fakeJwt(sub: string) {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'HS256' })}.${encode({ sub })}.assinatura`;
}

function memoryStorage(initial: StoredSession | null = null): TokenStorage & { value: StoredSession | null } {
  const storage = {
    value: initial,
    load: async () => storage.value,
    save: async (session: StoredSession) => {
      storage.value = session;
    },
    clear: async () => {
      storage.value = null;
    },
  };
  return storage;
}

const tokens = (sub: string, refreshToken: string) => ({
  accessToken: fakeJwt(sub),
  accessTokenExpiresAt: '2026-11-01T12:00:00Z',
  refreshToken,
});

describe('subjectOf', () => {
  it('lê o sub do JWT e ignora tokens malformados', () => {
    expect(subjectOf(fakeJwt('user-1'))).toBe('user-1');
    expect(subjectOf('abc')).toBeNull();
    expect(subjectOf('a.b.c')).toBeNull();
  });
});

describe('createSession', () => {
  it('faz login, guarda só o refresh token e mantém o acesso em memória', async () => {
    const storage = memoryStorage();
    const postAuth = jest.fn(async () => tokens('user-1', 'r1'));
    const session = createSession({ postAuth: postAuth as never, storage });

    await session.signIn('google', 'id-token');

    expect(postAuth).toHaveBeenCalledWith('/v1/auth/login', { provider: 'google', idToken: 'id-token' });
    expect(storage.value).toEqual({ userId: 'user-1', refreshToken: 'r1', provider: 'google' });
    expect(session.getState()).toEqual({ status: 'signedIn', userId: 'user-1' });
    expect(session.getAccessToken()).toBe(fakeJwt('user-1'));
  });

  it('lembra com quem o aluno entrou, também depois de renovar', async () => {
    const storage = memoryStorage({ userId: 'user-1', refreshToken: 'r1', provider: 'apple' });
    const session = createSession({ postAuth: jest.fn(async () => tokens('user-1', 'r2')) as never, storage });
    await session.restore();

    await session.refresh();

    expect(session.getProvider()).toBe('apple');
    expect(storage.value?.provider).toBe('apple');
  });

  it('guarda o identificador da Apple e o mantém ao renovar', async () => {
    const storage = memoryStorage();
    const postAuth = jest.fn(async () => tokens('user-1', 'r1'));
    const session = createSession({ postAuth: postAuth as never, storage });
    await session.signIn('apple', 'id-token', 'apple-user');

    await session.refresh();

    expect(session.getAppleUser()).toBe('apple-user');
    expect(storage.value?.appleUser).toBe('apple-user');
  });

  it('diz que saiu porque o acesso foi retirado', async () => {
    const storage = memoryStorage({ userId: 'user-1', refreshToken: 'r1' });
    const postAuth = jest.fn(async () => undefined);
    const session = createSession({ postAuth: postAuth as never, storage });
    await session.restore();

    await session.signOut('push-1', 'revoked');

    expect(postAuth).toHaveBeenCalledWith('/v1/auth/logout', { refreshToken: 'r1', pushToken: 'push-1' });
    expect(session.getState()).toEqual({ status: 'signedOut', reason: 'revoked' });
  });

  it('restaura a sessão sem chamar a rede', async () => {
    const postAuth = jest.fn();
    const session = createSession({
      postAuth: postAuth as never,
      storage: memoryStorage({ userId: 'user-1', refreshToken: 'r1' }),
    });
    await session.restore();
    expect(session.getState()).toEqual({ status: 'signedIn', userId: 'user-1' });
    expect(session.getAccessToken()).toBeNull();
    expect(postAuth).not.toHaveBeenCalled();
  });

  it('sem sessão guardada, restaura como deslogado', async () => {
    const session = createSession({ postAuth: jest.fn() as never, storage: memoryStorage() });
    await session.restore();
    expect(session.getState()).toEqual({ status: 'signedOut', reason: 'none' });
  });

  it('rotaciona o refresh token a cada renovação', async () => {
    const storage = memoryStorage({ userId: 'user-1', refreshToken: 'r1' });
    const postAuth = jest.fn(async () => tokens('user-1', 'r2'));
    const session = createSession({ postAuth: postAuth as never, storage });
    await session.restore();

    await expect(session.refresh()).resolves.toBe(fakeJwt('user-1'));
    expect(postAuth).toHaveBeenCalledWith('/v1/auth/refresh', { refreshToken: 'r1' });
    expect(storage.value?.refreshToken).toBe('r2');
  });

  it('encerra a sessão quando a renovação é recusada de forma permanente', async () => {
    const storage = memoryStorage({ userId: 'user-1', refreshToken: 'r1' });
    const postAuth = jest.fn(async () => {
      throw new ApiRequestError({ kind: 'http', status: 401 });
    });
    const session = createSession({ postAuth: postAuth as never, storage });
    await session.restore();

    await expect(session.refresh()).resolves.toBeNull();
    expect(session.getState()).toEqual({ status: 'signedOut', reason: 'expired' });
    expect(storage.value).toBeNull();
  });

  it('mantém a sessão quando a renovação falha por rede ou 5xx', async () => {
    const storage = memoryStorage({ userId: 'user-1', refreshToken: 'r1' });
    const postAuth = jest.fn(async () => {
      throw new ApiRequestError({ kind: 'network' });
    });
    const session = createSession({ postAuth: postAuth as never, storage });
    await session.restore();

    await expect(session.refresh()).resolves.toBeNull();
    expect(session.getState()).toEqual({ status: 'signedIn', userId: 'user-1' });
    expect(storage.value).not.toBeNull();
  });

  it('no logout envia o token deste aparelho, para o servidor parar de avisá-lo', async () => {
    const storage = memoryStorage({ userId: 'user-1', refreshToken: 'r1' });
    const postAuth = jest.fn(async () => undefined);
    const session = createSession({ postAuth: postAuth as never, storage });
    await session.restore();

    await session.signOut('ExponentPushToken[abc]');
    expect(postAuth).toHaveBeenCalledWith('/v1/auth/logout', { refreshToken: 'r1', pushToken: 'ExponentPushToken[abc]' });
  });

  it('sai da conta mesmo quando o logout no servidor falha', async () => {
    const storage = memoryStorage({ userId: 'user-1', refreshToken: 'r1' });
    const postAuth = jest.fn(async () => {
      throw new ApiRequestError({ kind: 'network' });
    });
    const session = createSession({ postAuth: postAuth as never, storage });
    await session.restore();

    await session.signOut();
    expect(postAuth).toHaveBeenCalledWith('/v1/auth/logout', { refreshToken: 'r1' });
    expect(session.getState()).toEqual({ status: 'signedOut', reason: 'none' });
    expect(storage.value).toBeNull();
  });

  it('notifica quem assina as mudanças de estado', async () => {
    const session = createSession({ postAuth: jest.fn() as never, storage: memoryStorage() });
    const listener = jest.fn();
    session.subscribe(listener);
    await session.restore();
    expect(listener).toHaveBeenCalledWith({ status: 'signedOut', reason: 'none' });
  });
});

describe('exclusão da conta', () => {
  const refused = (status: number, code = 'UNAUTHENTICATED') =>
    new ApiRequestError({ kind: 'http', status, apiError: { code: code as 'UNAUTHENTICATED', message: 'x', correlationId: 'c' } });

  async function open(initial: Partial<StoredSession> = {}) {
    const storage = memoryStorage({ userId: 'user-1', refreshToken: 'r1', ...initial });
    const postAuth = jest.fn(async (_path: string, _body: unknown) => tokens('user-1', 'r2'));
    const session = createSession({ postAuth: postAuth as never, storage });
    const wipe = jest.fn(async (_userId: string) => undefined);
    session.onAccountDeleted(wipe);
    await session.restore();
    return { session, storage, postAuth, wipe };
  }

  const deleted = { status: 'signedOut', reason: 'deleted' };

  it('marca no aparelho antes de enviar, e no aceite limpa o aparelho sem chamar o logout', async () => {
    const { session, storage, postAuth, wipe } = await open();
    const send = jest.fn(async () => expect(storage.value?.deletionRequested).toBe(true));

    await session.requestDeletion(send);

    expect(send).toHaveBeenCalledTimes(1);
    expect(wipe).toHaveBeenCalledWith('user-1');
    expect(storage.value).toBeNull();
    expect(session.getState()).toEqual(deleted);
    expect(postAuth.mock.calls.map(([path]) => path)).toEqual(['/v1/auth/refresh']);
  });

  it('com a resposta perdida, o 401 da renovação seguinte é a conta excluída', async () => {
    const { session, storage, postAuth, wipe } = await open();
    const lost = session.requestDeletion(async () => {
      throw new ApiRequestError({ kind: 'network' });
    });
    await expect(lost).rejects.toThrow(ApiRequestError);
    expect(storage.value?.deletionRequested).toBe(true);
    postAuth.mockRejectedValue(refused(401));

    await session.refresh();

    expect(wipe).toHaveBeenCalledWith('user-1');
    expect(session.getState()).toEqual(deleted);
  });

  it('a marca vale depois de o app reabrir', async () => {
    const { session, postAuth, wipe } = await open({ deletionRequested: true });
    postAuth.mockRejectedValue(refused(401));

    await session.refresh();

    expect(wipe).toHaveBeenCalled();
    expect(session.getState()).toEqual(deleted);
  });

  it('409 na renovação é a conta em exclusão, mesmo sem marca', async () => {
    const { session, postAuth, wipe } = await open();
    postAuth.mockRejectedValue(refused(409, 'ACCOUNT_DELETING'));

    await session.refresh();

    expect(wipe).toHaveBeenCalled();
    expect(session.getState()).toEqual(deleted);
  });

  it('sem marca, o 401 é só sessão vencida e nada é apagado', async () => {
    const { session, postAuth, wipe } = await open();
    postAuth.mockRejectedValue(refused(401));
    const send = jest.fn();

    await expect(session.requestDeletion(send)).rejects.toThrow(ApiRequestError);

    expect(send).not.toHaveBeenCalled();
    expect(wipe).not.toHaveBeenCalled();
    expect(session.getState()).toEqual({ status: 'signedOut', reason: 'expired' });
  });

  it('sem conexão para renovar, não envia nem marca', async () => {
    const { session, storage, postAuth } = await open();
    postAuth.mockRejectedValue(new ApiRequestError({ kind: 'network' }));
    const send = jest.fn();

    await expect(session.requestDeletion(send)).rejects.toThrow(ApiRequestError);

    expect(send).not.toHaveBeenCalled();
    expect(storage.value?.deletionRequested).toBeUndefined();
  });

  it('recusa definitiva tira a marca', async () => {
    const { session, storage, wipe } = await open();

    await expect(
      session.requestDeletion(async () => {
        throw refused(404, 'NOT_FOUND');
      }),
    ).rejects.toThrow(ApiRequestError);

    expect(storage.value?.deletionRequested).toBe(false);
    expect(wipe).not.toHaveBeenCalled();
  });

  it('renovar com sucesso mostra que a conta existe e tira a marca', async () => {
    const { session, storage } = await open({ deletionRequested: true });

    await session.refresh();

    expect(storage.value?.deletionRequested).toBeUndefined();
  });

  it('renovações ao mesmo tempo usam o refresh token uma só vez', async () => {
    const { session, postAuth } = await open();

    await Promise.all([session.refresh(), session.refresh()]);

    expect(postAuth).toHaveBeenCalledTimes(1);
  });
});
