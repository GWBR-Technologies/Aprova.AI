import * as AppleAuthentication from 'expo-apple-authentication';
import { AppState, Platform } from 'react-native';

import { session } from '@/core/api/http';
import { registeredPushToken } from '@/core/events/push-registration';

const { REVOKED, NOT_FOUND } = AppleAuthentication.AppleAuthenticationCredentialState;

/**
 * Sai da conta quando o aluno retira o acesso nos ajustes da conta Apple (TN3194 da Apple). O aviso
 * só chega com o app aberto, então a situação também é conferida ao entrar e ao voltar ao primeiro
 * plano. O outbox não é tocado: o que não saiu segue quando o aluno entrar de novo.
 * Devolve a função que remove os ouvintes.
 */
export function watchAppleAccess(): () => void {
  if (Platform.OS !== 'ios' || session.getProvider() !== 'apple') return () => undefined;

  let stopped = false;
  const leave = () => {
    if (stopped) return;
    stopped = true;
    session.signOut(registeredPushToken(), 'revoked').catch(() => undefined);
  };
  const check = async () => {
    const user = session.getAppleUser();
    if (!user) return;
    const state = await AppleAuthentication.getCredentialStateAsync(user);
    if (state === REVOKED || state === NOT_FOUND) leave();
  };
  // Sem resposta (no simulador a consulta sempre falha), a sessão continua.
  const recheck = () => void check().catch(() => undefined);

  const revocation = AppleAuthentication.addRevokeListener(leave);
  const appState = AppState.addEventListener('change', (status) => {
    if (status === 'active') recheck();
  });
  recheck();

  return () => {
    stopped = true;
    revocation.remove();
    appState.remove();
  };
}
