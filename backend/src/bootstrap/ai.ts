import { optionalEnv, requireEnv } from './env.ts';
import { isDevelopmentOrTest, isLocalDatabase, isLocalHost } from './local-only.ts';

const OPENAI_URL = 'https://api.openai.com/v1';
/** Não é segredo: é a única chave que o servidor simulado aceita. */
export const FAKE_AI_KEY = 'ia-simulada';

export type AiConnection = { baseURL: string; apiKey: string; simulated: boolean };

/**
 * Endereço e chave da IA. AI_FAKE_URL troca o provedor pelo servidor simulado (§17.1 do guia), que
 * inventa notas. Por isso cada condição abaixo, sozinha, impede o Worker de subir com ele: em produção
 * o NODE_ENV vem da imagem, o banco não é local e a chave verdadeira está no ambiente.
 */
export function aiConnectionFromEnv(): AiConnection {
  const fakeUrl = optionalEnv('AI_FAKE_URL');
  if (!fakeUrl) return { baseURL: OPENAI_URL, apiKey: requireEnv('OPENAI_API_KEY'), simulated: false };

  const refuse = (reason: string) => new Error(`AI_FAKE_URL recusada: ${reason}`);
  if (!isDevelopmentOrTest()) throw refuse('só vale com NODE_ENV=development ou NODE_ENV=test');
  if (optionalEnv('OPENAI_API_KEY')) throw refuse('retire OPENAI_API_KEY do ambiente');
  const url = URL.parse(fakeUrl);
  if (url?.protocol !== 'http:' || !isLocalHost(url.hostname)) throw refuse('o servidor simulado precisa ser local');
  if (!isLocalDatabase(requireEnv('DATABASE_URL'))) throw refuse('o banco precisa ser local');
  return { baseURL: fakeUrl, apiKey: FAKE_AI_KEY, simulated: true };
}
