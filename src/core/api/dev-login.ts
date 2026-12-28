// Login no ambiente local (infra/dev): um emissor de teste entrega o token no lugar do Google, e o
// servidor local o confere como confere o de verdade. Só existe em desenvolvimento e na própria máquina.
import { ApiRequestError } from './errors';
import { isLocalDevUrl } from './secure-url';

/** Conta que o ambiente local já cria com Premium. */
const TEST_STUDENT = 'aluno-teste';

const issuerUrl = () => process.env.EXPO_PUBLIC_DEV_LOGIN_URL ?? '';

export function isDevLoginAvailable(): boolean {
  return isLocalDevUrl(issuerUrl());
}

export async function getDevCredential(): Promise<{ idToken: string }> {
  if (!isDevLoginAvailable()) throw new Error('DEV_LOGIN_UNAVAILABLE');
  const response = await fetch(`${issuerUrl()}?provider=google&sub=${TEST_STUDENT}`);
  if (!response.ok) throw new ApiRequestError({ kind: 'http', status: response.status });
  const { idToken } = (await response.json()) as { idToken?: unknown };
  if (typeof idToken !== 'string') throw new ApiRequestError({ kind: 'http', status: 502 });
  return { idToken };
}
