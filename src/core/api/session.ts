import type {
  AuthTokens,
  IdentityProvider,
  LoginRequest,
  LogoutRequest,
  RefreshRequest,
} from '@contracts/auth/auth';

import { ApiRequestError } from './errors';
import type { StoredSession, TokenStorage } from '../storage/token-storage';

export type SessionState =
  | { status: 'loading' }
  | { status: 'signedOut'; reason: 'none' | 'expired' | 'deleted' | 'revoked' }
  | { status: 'signedIn'; userId: string };

type PostAuth = <T>(path: string, body: unknown) => Promise<T>;

export type SessionConfig = {
  /** POST sem token nos endpoints `/v1/auth/*`. */
  postAuth: PostAuth;
  storage: TokenStorage;
};

/** Lê `sub` do JWT só para identificar o usuário no aparelho; a API é quem valida o token. */
export function subjectOf(accessToken: string): string | null {
  const payload = accessToken.split('.')[1];
  if (!payload) return null;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
    const parsed: unknown = JSON.parse(json);
    const sub = (parsed as { sub?: unknown }).sub;
    return typeof sub === 'string' ? sub : null;
  } catch {
    return null;
  }
}

export function createSession({ postAuth, storage }: SessionConfig) {
  let accessToken: string | null = null;
  let stored: StoredSession | null = null;
  let state: SessionState = { status: 'loading' };
  const listeners = new Set<(next: SessionState) => void>();
  let refreshing: Promise<string | null> | null = null;
  let wipeDevice: (userId: string) => Promise<void> = async () => undefined;

  function setState(next: SessionState) {
    state = next;
    listeners.forEach((listener) => listener(next));
  }

  async function endSession(reason: 'none' | 'expired' | 'deleted' | 'revoked') {
    accessToken = null;
    stored = null;
    await storage.clear();
    setState({ status: 'signedOut', reason });
  }

  async function remember(next: StoredSession) {
    stored = next;
    await storage.save(next);
  }

  // Receber tokens prova que a conta continua existindo, então a marca de exclusão não é copiada.
  async function adopt(tokens: AuthTokens, account: Pick<StoredSession, 'userId' | 'provider' | 'appleUser'>) {
    const { userId, provider, appleUser } = account;
    accessToken = tokens.accessToken;
    await remember({ userId, provider, appleUser, refreshToken: tokens.refreshToken });
    setState({ status: 'signedIn', userId });
  }

  const accountDeleted = () => state.status === 'signedOut' && state.reason === 'deleted';

  /** Limpa o aparelho antes de esquecer a sessão, para uma interrupção no meio ser refeita. */
  async function dropDeletedAccount(userId: string) {
    await wipeDevice(userId).catch(() => undefined);
    await endSession('deleted');
  }

  async function renew(): Promise<string | null> {
    if (!stored) return null;
    const account = stored;
    const { userId, refreshToken, deletionRequested } = account;
    const body: RefreshRequest = { refreshToken };
    try {
      const tokens = await postAuth<AuthTokens>('/v1/auth/refresh', body);
      // A sessão pode ter terminado enquanto a resposta vinha: não a traz de volta.
      if (!stored) return null;
      await adopt(tokens, account);
      return tokens.accessToken;
    } catch (error) {
      if (error instanceof ApiRequestError && !error.retryable) {
        const gone = error.apiError?.code === 'ACCOUNT_DELETING' || (deletionRequested && error.status === 401);
        if (gone) await dropDeletedAccount(userId);
        else await endSession('expired');
      }
      return null;
    }
  }

  /** Uma renovação por vez: o refresh token muda a cada uso e não pode ser enviado duas vezes. */
  function refresh(): Promise<string | null> {
    refreshing ??= renew().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  return {
    getState: () => state,
    getAccessToken: () => accessToken,
    getProvider: () => stored?.provider,
    getAppleUser: () => stored?.appleUser,

    subscribe(listener: (next: SessionState) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** Restaura a sessão do SecureStore sem rede: o token de acesso é obtido no primeiro 401. */
    async restore() {
      stored = await storage.load();
      setState(stored ? { status: 'signedIn', userId: stored.userId } : { status: 'signedOut', reason: 'none' });
    },

    async signIn(provider: IdentityProvider, idToken: string, appleUser?: string) {
      const body: LoginRequest = { provider, idToken };
      const tokens = await postAuth<AuthTokens>('/v1/auth/login', body);
      const userId = subjectOf(tokens.accessToken);
      if (!userId) throw new Error('Resposta de login sem identificação do usuário.');
      await adopt(tokens, { userId, provider, appleUser });
    },

    /**
     * Renovação usada pelo cliente HTTP em caso de 401. Falha permanente (4xx) encerra a sessão;
     * falha transitória mantém a sessão para o aluno continuar enfileirando comandos offline.
     */
    refresh,

    /** `pushToken` faz o servidor parar de avisar este aparelho sobre a conta que sai. */
    async signOut(pushToken?: string, reason: 'none' | 'revoked' = 'none') {
      const refreshToken = stored?.refreshToken;
      if (refreshToken) {
        const body: LogoutRequest = { refreshToken, pushToken };
        // O logout local não depende da resposta do servidor.
        await postAuth('/v1/auth/logout', body).catch(() => undefined);
      }
      await endSession(reason);
    },

    /** Registrado na composição do app, que sabe o que há no aparelho. */
    onAccountDeleted(wipe: (userId: string) => Promise<void>) {
      wipeDevice = wipe;
    },

    /**
     * Pede a exclusão gravando antes, no aparelho, que ela foi pedida: se a resposta se perder, é a
     * marca que distingue, na renovação seguinte, a conta excluída de uma sessão vencida. A renovação
     * de antes garante que a sessão ainda valia quando a marca foi gravada. O servidor já encerra as
     * sessões, então não há logout a chamar.
     */
    async requestDeletion(send: () => Promise<unknown>): Promise<void> {
      const renewed = await refresh();
      if (accountDeleted()) return;
      if (!renewed || !stored) throw new ApiRequestError({ kind: 'network' });
      const { userId } = stored;
      await remember({ ...stored, deletionRequested: true });
      try {
        await send();
      } catch (error) {
        if (accountDeleted()) return;
        // Recusa definitiva: o servidor não vai excluir, então a marca sai.
        if (error instanceof ApiRequestError && !error.retryable && stored) {
          await remember({ ...stored, deletionRequested: false });
        }
        throw error;
      }
      if (!accountDeleted()) await dropDeletedAccount(userId);
    },
  };
}

export type Session = ReturnType<typeof createSession>;
