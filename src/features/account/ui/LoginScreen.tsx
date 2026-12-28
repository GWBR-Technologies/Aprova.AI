import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { DeveloperCredit, Wordmark } from '@/components/Brand';
import { Button } from '@/components/Button';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Screen } from '@/components/Screen';
import { Spacing } from '@/constants/theme';
import { getDevCredential, isDevLoginAvailable } from '@/core/api/dev-login';
import { ApiRequestError } from '@/core/api/errors';
import { session } from '@/core/api/http';
import {
  getAppleCredential,
  getGoogleCredential,
  isAppleSignInAvailable,
  SignInUnavailableError,
  type ProviderCredential,
} from '@/core/api/provider-sign-in';
import { useSessionState } from '@/core/api/use-session';
import { useIsOnline } from '@/hooks/use-is-online';
import type { IdentityProvider } from '@contracts/auth/auth';

/** O `409` do login é a conta ainda em exclusão, e a mensagem do servidor já vem pronta para o aluno. */
function failureMessage(failure: unknown): string {
  if (failure instanceof SignInUnavailableError) return failure.message;
  if (failure instanceof ApiRequestError && failure.status === 409 && failure.apiError) return failure.apiError.message;
  return 'Não foi possível entrar. Verifique a conexão e tente de novo.';
}

/** `test` é o aluno do ambiente local, que entra pelo mesmo login do Google. */
type SignInOption = IdentityProvider | 'test';

const signInOptions: Record<SignInOption, { provider: IdentityProvider; credential: () => Promise<ProviderCredential | null> }> = {
  google: { provider: 'google', credential: getGoogleCredential },
  apple: { provider: 'apple', credential: getAppleCredential },
  test: { provider: 'google', credential: getDevCredential },
};

export function LoginScreen() {
  const state = useSessionState();
  const online = useIsOnline();
  const [pending, setPending] = useState<SignInOption | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    void isAppleSignInAvailable().then(setAppleAvailable);
  }, []);

  async function signIn(option: SignInOption) {
    const { provider, credential: getCredential } = signInOptions[option];
    setPending(option);
    setError(null);
    try {
      const credential = await getCredential();
      // O usuário cancelou a tela do provedor: não é erro.
      if (credential) await session.signIn(provider, credential.idToken, credential.appleUser);
    } catch (failure) {
      setError(option === 'test' ? 'O ambiente local não respondeu. Confira se ele está no ar.' : failureMessage(failure));
    } finally {
      setPending(null);
    }
  }

  const reason = state.status === 'signedOut' ? state.reason : 'none';

  return (
    <Screen>
      <View style={styles.brand}>
        <Wordmark />
      </View>

      <View>
        <AppText variant="section">Bem-vindo</AppText>
        <AppText tone="muted">Continue de onde parou nos seus estudos para o vestibular.</AppText>
      </View>

      {reason === 'expired' ? <Banner tone="warning" announce message="Sua sessão terminou. Entre de novo para continuar." /> : null}
      {reason === 'revoked' ? (
        <Banner
          tone="warning"
          announce
          message="O acesso deste app à sua conta Apple foi retirado. O que ainda não foi enviado continua neste aparelho e segue quando você entrar de novo com a mesma conta."
        />
      ) : null}
      {reason === 'deleted' ? (
        <Banner tone="warning" announce message="A exclusão da sua conta foi aceita e você saiu dela neste aparelho." />
      ) : null}
      {error ? <Banner tone="error" announce message={error} /> : null}

      <View style={styles.actions}>
        {!online ? <OfflineNotice message="Para entrar é preciso internet." /> : null}
        <Button
          label="Continuar com Google"
          variant="accent"
          loading={pending === 'google'}
          disabled={!online || (pending !== null && pending !== 'google')}
          onPress={() => void signIn('google')}
        />
        {appleAvailable ? (
          <Button
            label="Continuar com Apple"
            variant="outline"
            loading={pending === 'apple'}
            disabled={!online || (pending !== null && pending !== 'apple')}
            onPress={() => void signIn('apple')}
          />
        ) : null}
      </View>

      {isDevLoginAvailable() ? (
        <View style={styles.actions}>
          <AppText variant="caption" tone="muted">
            Ambiente local de desenvolvimento
          </AppText>
          <Button
            label="Entrar como aluno de teste"
            variant="tonal"
            loading={pending === 'test'}
            disabled={pending !== null && pending !== 'test'}
            onPress={() => void signIn('test')}
          />
        </View>
      ) : null}

      {/* Termos de uso e política de privacidade entram aqui quando existirem (LGPD em aberto). */}
      <View style={styles.credit}>
        <DeveloperCredit />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { marginTop: Spacing.five, marginBottom: Spacing.three, alignItems: 'center' },
  actions: { gap: Spacing.two },
  credit: { marginTop: Spacing.four },
});
