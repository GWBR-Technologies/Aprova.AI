import * as AppleAuthentication from 'expo-apple-authentication';
import { GoogleSignin, isCancelledResponse } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';

// Identificadores de cliente OAuth do Google: públicos por natureza (§5.4 do guia).
const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;
// Sem o GoogleService-Info.plist, o iOS também precisa do cliente dele.
const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

let googleConfigured = false;

/** O cliente a usar, ou `undefined` quando falta configuração: no iOS, a biblioteca recusa sem o dele. */
const googleClient = () => (Platform.OS === 'ios' && !googleIosClientId ? undefined : googleWebClientId);

export class SignInUnavailableError extends Error {
  constructor() {
    super('Login indisponível neste aparelho.');
    this.name = 'SignInUnavailableError';
  }
}

function configureGoogle(webClientId: string) {
  if (googleConfigured) return;
  GoogleSignin.configure({ webClientId, ...(googleIosClientId ? { iosClientId: googleIosClientId } : {}) });
  googleConfigured = true;
}

export type ProviderCredential = {
  idToken: string;
  /** Só na Apple: identifica o aluno para conferir depois se o acesso continua autorizado. */
  appleUser?: string;
};

/** `null` quando o usuário cancela a tela do provedor. */
export async function getGoogleCredential(): Promise<ProviderCredential | null> {
  const webClientId = googleClient();
  if (!webClientId) throw new SignInUnavailableError();
  configureGoogle(webClientId);
  const response = await GoogleSignin.signIn();
  if (isCancelledResponse(response)) return null;
  const { idToken } = response.data;
  return idToken ? { idToken } : null;
}

/** `null` quando o usuário cancela a tela do provedor. */
export async function getAppleCredential(): Promise<ProviderCredential | null> {
  if (!(await isAppleSignInAvailable())) throw new SignInUnavailableError();
  try {
    const credential = await AppleAuthentication.signInAsync({ requestedScopes: [] });
    const { identityToken, user } = credential;
    return identityToken ? { idToken: identityToken, appleUser: user } : null;
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return null;
    throw error;
  }
}

/**
 * Refaz o login da Apple para obter o código com que o servidor revoga o acesso. `null` é o aluno
 * desistindo; o código é opcional, então uma falha da Apple não impede a exclusão.
 */
export async function confirmWithApple(): Promise<{ authorizationCode?: string } | null> {
  try {
    const credential = await AppleAuthentication.signInAsync({ requestedScopes: [] });
    return { authorizationCode: credential.authorizationCode ?? undefined };
  } catch (error) {
    return (error as { code?: string }).code === 'ERR_REQUEST_CANCELED' ? null : {};
  }
}

/** Tira do aparelho a conta Google lembrada pelo SDK. */
export async function forgetGoogleAccount(): Promise<void> {
  const webClientId = googleClient();
  if (!webClientId) return;
  configureGoogle(webClientId);
  await GoogleSignin.signOut();
}

/** A Apple só existe no iOS; no Android o botão não é exibido. */
export function isAppleSignInAvailable(): Promise<boolean> {
  return Platform.OS === 'ios' ? AppleAuthentication.isAvailableAsync() : Promise.resolve(false);
}
