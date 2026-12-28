export type IdentityProvider = 'google' | 'apple';

export type LoginRequest = {
  provider: IdentityProvider;
  idToken: string;
  createIfMissing?: boolean; // ausente vale true; com false, um login sem conta recebe ACCOUNT_NOT_FOUND e nada é criado
};

export type RefreshRequest = {
  refreshToken: string;
};

export type LogoutRequest = {
  refreshToken: string;
  pushToken?: string; // token do Expo deste aparelho, para que ele deixe de receber avisos da conta
};

export type AuthTokens = {
  accessToken: string;
  accessTokenExpiresAt: string; // ISO 8601 em UTC
  refreshToken: string;
};
