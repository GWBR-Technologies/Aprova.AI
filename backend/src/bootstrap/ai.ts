import type { EssayCorrectionPrompt } from '../infrastructure/ai/prompts/essay-correction.prompt.ts';
import { CURRENT_TRANSCRIPTION_PROMPT } from '../infrastructure/ai/prompts/essay-transcription.prompt.ts';
import type { AiPrices } from '../workers/essay-correction/essay-correction.worker.ts';
import { intEnv, numberEnv, optionalEnv, requireEnv } from './env.ts';
import { isDevelopmentOrTest, isLocalDatabase, isLocalHost } from './local-only.ts';

const MAX_INVALID_OUTPUT_ATTEMPTS = 2;
// Proposta a calibrar com folhas reais: acima disso, a folha é tratada como ilegível.
const MAX_ILLEGIBLE_RATIO = 0.1;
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
  // Ausente só no comando que não usa banco: o Worker a exige na partida.
  const databaseUrl = optionalEnv('DATABASE_URL');
  if (databaseUrl && !isLocalDatabase(databaseUrl)) throw refuse('o banco precisa ser local');
  return { baseURL: fakeUrl, apiKey: FAKE_AI_KEY, simulated: true };
}

export function aiPricesFromEnv(): AiPrices {
  const price = (name: string) => {
    const value = numberEnv(name);
    if (value === undefined) throw new Error(`Variável de ambiente obrigatória ausente: ${name}`);
    return value;
  };
  return {
    inputPerM: price('AI_PRICE_INPUT_PER_M'),
    cachedInputPerM: price('AI_PRICE_CACHED_INPUT_PER_M'),
    outputPerM: price('AI_PRICE_OUTPUT_PER_M'),
  };
}

/** As regras dos dois passos, iguais no Worker e na comparação com corretores. */
export const correctionRules = (prompt: EssayCorrectionPrompt) => ({
  correction: {
    exam: prompt.exam,
    promptVersion: prompt.version,
    parse: (raw: unknown) => prompt.gradingSchema.safeParse(raw).data ?? null,
  },
  transcription: {
    promptVersion: CURRENT_TRANSCRIPTION_PROMPT.version,
    parse: (raw: unknown) => CURRENT_TRANSCRIPTION_PROMPT.resultSchema.safeParse(raw).data ?? null,
    maxChars: intEnv('ESSAY_TRANSCRIPT_MAX_CHARS', 10_000),
    maxIllegibleRatio: MAX_ILLEGIBLE_RATIO,
  },
  maxInvalidOutputAttempts: MAX_INVALID_OUTPUT_ATTEMPTS,
});
