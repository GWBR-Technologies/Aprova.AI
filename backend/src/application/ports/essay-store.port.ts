import type { EssayResult } from '@contracts/queries/essay-result.ts';
import type { EssayFailureCode, EssayStatus } from '@contracts/queries/get-essay.query.ts';

export type EssayRecord = {
  id: string;
  userId: string;
  themeId: string | null; // null só nas redações anteriores ao envio por foto
  themeVersion: number | null;
  pageCount: number | null;
  text: string | null; // transcrição da folha; null até o Worker transcrever
  status: EssayStatus;
  quotaPeriod: string;
  version: number;
  result: EssayResult | null;
  failureCode: EssayFailureCode | null;
  createdAt: Date;
};

export type EssayOutcome = {
  result: EssayResult;
  // null quando o servidor deu a nota sem chamar a correção
  promptVersion: string | null;
  model: string | null;
  /** true devolve a cota; quem chama a devolve na mesma transação. */
  quotaRefunded: boolean;
};

export interface EssayRepository {
  /** false quando o essayId já existe. */
  insert(essay: {
    id: string;
    userId: string;
    commandId: string;
    themeId: string;
    themeVersion: number;
    pageCount: number;
    quotaPeriod: string;
    submittedAt: Date; // hora do aparelho, nunca depois do recebimento
  }): Promise<boolean>;
  find(id: string): Promise<EssayRecord | null>;
  /** Redações aceitas do usuário a partir de `since`, em qualquer estado. */
  countSince(userId: string, since: Date): Promise<number>;
  /** Redações do período que não gastaram a cota: as que a devolveram e as que ainda estão em processamento. */
  countUnspent(userId: string, quotaPeriod: string): Promise<number>;
  /** Guarda a transcrição uma única vez: não altera uma já gravada nem uma redação encerrada. */
  saveTranscript(id: string, text: string, at: Date): Promise<void>;
  /** Apaga a transcrição de uma redação em processamento, quando o aluno retira a autorização da IA. */
  clearTranscript(id: string, at: Date): Promise<void>;
  /** Só altera redações em processamento; devolve null quando nada mudou. */
  complete(
    id: string,
    outcome: EssayOutcome,
    at: Date,
  ): Promise<EssayRecord | null>;
  /** Marca também que a cota foi devolvida; quem chama a devolve na mesma transação. */
  fail(id: string, failureCode: EssayFailureCode, at: Date): Promise<EssayRecord | null>;
}

export interface EssayQuotaRepository {
  /** Incrementa o uso se estiver abaixo do limite (§7.2 do guia); devolve o novo uso ou null se esgotada. */
  reserve(userId: string, period: string, limit: number): Promise<number | null>;
  release(userId: string, period: string): Promise<void>;
}

export type AiStep = 'transcription' | 'correction';

export type AiUsageRecord = {
  essayId: string;
  step: AiStep;
  attempt: number;
  model: string;
  promptVersion: string;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  costUsd: number;
};

export interface AiUsageRepository {
  record(usage: AiUsageRecord): Promise<void>;
  countForEssay(essayId: string, step: AiStep): Promise<number>;
  costSince(since: Date): Promise<number>;
}
