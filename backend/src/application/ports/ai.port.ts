import type { EssayThemeRecord } from './essay-theme.port.ts';

export type AiUsage = {
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
};

export type AiOutput = {
  raw: unknown; // saída bruta; só o Worker a vê e ela é validada antes de qualquer uso
  model: string;
  usage: AiUsage;
};

export interface AiPort {
  /** Copia o texto manuscrito das páginas (JPEG, em ordem), sem corrigir nada. */
  transcribeEssay(input: { pages: Uint8Array[]; promptVersion: string }, opts: { signal: AbortSignal }): Promise<AiOutput>;
  correctEssay(input: { essayText: string; theme: EssayThemeRecord; promptVersion: string }, opts: { signal: AbortSignal }): Promise<AiOutput>;
}

/** Tempo limite, 429 ou 5xx: o BullMQ repete. */
export class TransientAiError extends Error {}

/** Conteúdo rejeitado ou requisição inválida: sem novas tentativas. */
export class PermanentAiError extends Error {}
