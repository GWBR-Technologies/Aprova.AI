import type OpenAI from 'openai';
import type { z } from 'zod';

import type { EssayThemeRecord } from '../../../application/ports/essay-theme.port.ts';
import type { EssayGrading } from '../../../domain/essay/grading.ts';
import { enemV1 } from './essay-correction.enem-v1.ts';

import type { ExamId } from '@contracts/queries/get-study-profile.query.ts';

/**
 * Uma versão do prompt de correção (§10.4 do guia). Cada versão fica num arquivo próprio,
 * `essay-correction.<vestibular>-v<N>.ts`, e entra no registro abaixo.
 */
export type EssayCorrectionPrompt = {
  version: string;
  /** Vestibular cuja rubrica o prompt aplica. */
  exam: ExamId;
  /** Prefixo estável (instruções e rubrica), enviado primeiro para aproveitar o cache de entrada. */
  instructions: string;
  /**
   * Monta a entrada com o tema e, por último, o texto da redação. Nunca inclui dados do aluno. O texto
   * é dado, não instrução: as instruções precisam dizer isso ao modelo.
   */
  buildInput: (essayText: string, theme: EssayThemeRecord) => string;
  /** Formato de saída estruturada pedido ao modelo, conforme a documentação da API. */
  textFormat: OpenAI.Responses.ResponseTextConfig;
  /** Esquema da avaliação; a saída da IA só é usada depois de passar por ele. */
  gradingSchema: z.ZodType<EssayGrading>;
};

// Estar registrada não ativa uma versão: o Worker só consome a fila com AI_PROMPT_VERSION definida. A
// enem-v1 não pode ir para produção antes da comparação com corretores (§10.4 do guia).
export const essayCorrectionPrompts: Record<string, EssayCorrectionPrompt> = { [enemV1.version]: enemV1 };
