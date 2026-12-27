import type { AiOutput, AiPort } from '../../src/application/ports/ai.port.ts';
import { CURRENT_TRANSCRIPTION_PROMPT } from '../../src/infrastructure/ai/prompts/essay-transcription.prompt.ts';

const output = (raw: unknown): AiOutput => ({ raw, model: 'falso', usage: { inputTokens: 10, cachedInputTokens: 0, outputTokens: 5 } });

/** IA falsa e determinística: um dublê de teste, não dado de produto (§17 do guia). */
export const fakeEssayAi = (correction: unknown, lines = ['Texto de teste.']): AiPort => ({
  transcribeEssay: async () => output({ readable: true, lines }),
  correctEssay: async () => output(correction),
});

export const testTranscription = {
  promptVersion: 'transcricao-teste',
  parse: (raw: unknown) => CURRENT_TRANSCRIPTION_PROMPT.resultSchema.safeParse(raw).data ?? null,
  maxChars: 200,
  maxIllegibleRatio: 0.1,
};
