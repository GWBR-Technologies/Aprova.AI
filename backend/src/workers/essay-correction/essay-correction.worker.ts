import { isConsentWithdrawn } from '../../application/consent-versions.ts';
import { type EssayGrading, gradingResult, isTooShort, rubricFor, tooShortResult } from '../../application/essay-grading.ts';
import { assessTranscription } from '../../application/essay-transcription.ts';
import { type AiOutput, type AiPort, type AiUsage, PermanentAiError } from '../../application/ports/ai.port.ts';
import { type EssayImagePort, essayPages } from '../../application/ports/essay-image.port.ts';
import type { AiStep, EssayOutcome, EssayRecord } from '../../application/ports/essay-store.port.ts';
import type { Logger } from '../../application/ports/logger.port.ts';
import { type Delivery, type MessageHandler, PermanentFailure } from '../../application/ports/queue.port.ts';
import type { Tx, UnitOfWork } from '../../application/ports/unit-of-work.port.ts';

import type { EssaySubmitted } from '@contracts/events/essay.event.ts';
import type { ExamId } from '@contracts/queries/get-study-profile.query.ts';
import type { EssayFailureCode } from '@contracts/queries/get-essay.query.ts';

const CONSUMER = 'essay-correction';

/** Preços por 1 milhão de tokens (§10.5 do guia), vindos da configuração. */
export type AiPrices = { inputPerM: number; cachedInputPerM: number; outputPerM: number };

type Deps = {
  uow: UnitOfWork;
  ai: AiPort;
  images: EssayImagePort;
  logger: Logger;
  now: () => Date;
  newId: () => string;
  correction: {
    exam: ExamId;
    promptVersion: string;
    /** Valida a saída bruta contra o esquema da versão do prompt; null quando ela não serve. */
    parse: (raw: unknown) => EssayGrading | null;
  };
  transcription: {
    promptVersion: string;
    /** Valida a saída bruta da transcrição; null quando ela não serve. */
    parse: (raw: unknown) => { readable: boolean; lines: string[] } | null;
    /** Limite técnico: um texto maior que qualquer folha é tratado como saída inválida. */
    maxChars: number;
    /** Fração de palavras ilegíveis acima da qual a folha é recusada. */
    maxIllegibleRatio: number;
  };
  prices: AiPrices;
  /** Tempo limite de cada chamada à IA. */
  timeoutMs: number;
  /** Saídas inválidas aceitas em cada passo antes da falha permanente (proposta inicial: 2). */
  maxInvalidOutputAttempts: number;
};

class InvalidAiOutput extends Error {
  readonly final: boolean;

  constructor(final: boolean) {
    super('Saída da IA fora do esquema');
    this.final = final;
  }
}

export function aiCostUsd(usage: AiUsage, prices: AiPrices): number {
  const uncached = Math.max(usage.inputTokens - usage.cachedInputTokens, 0);
  return (uncached * prices.inputPerM + usage.cachedInputTokens * prices.cachedInputPerM + usage.outputTokens * prices.outputPerM) / 1_000_000;
}

/** A foto não serve ou o aluno retirou a autorização. É um desfecho esperado, não uma falha de operação. */
class ExpectedFailure extends Error {
  readonly failureCode: EssayFailureCode;

  constructor(failureCode: EssayFailureCode, reason: string) {
    super(reason);
    this.failureCode = failureCode;
  }
}

/** Falta um dado que nenhuma nova tentativa vai trazer. */
class MissingInput extends Error {}

// O Content-Type é declarado por quem envia; os primeiros bytes confirmam que é um JPEG.
const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

/**
 * Pipeline do §10.1 do guia: transcreve as fotos, corrige o texto e apaga as fotos. O registro do
 * eventId acontece só na transação que grava o resultado (ou a falha), e o armazenamento e a IA são
 * chamados fora de transação para não segurar conexão do banco.
 */
export function makeEssayCorrectionProcessor(deps: Deps): MessageHandler {
  /**
   * Só depois de a redação chegar a um estado final. Não conseguir apagar não desfaz a correção: a
   * regra de ciclo de vida do armazenamento apaga o que sobrar.
   */
  async function removeImages(essay: EssayRecord, message: EssaySubmitted) {
    if (essay.pageCount === null || essay.status === 'processing') return;
    try {
      await deps.images.remove(essayPages(essay.userId, essay.id, essay.pageCount));
    } catch (err) {
      deps.logger.warn({ correlationId: message.correlationId, eventId: message.eventId, err }, 'Fotos da redação não foram apagadas');
    }
  }

  /** Grava a falha e devolve a cota (§7.2 do guia); `deadLetter` leva a mensagem também para a dead-letter. */
  async function recordFailure(delivery: Delivery, message: EssaySubmitted, failureCode: EssayFailureCode, deadLetter: string | null) {
    const now = deps.now();
    const failed = await deps.uow.run(async (tx) => {
      if (!(await tx.processedEvents.claim(CONSUMER, message.eventId))) return null;
      // Sem a autorização, a cópia do texto feita pela IA também sai.
      if (failureCode === 'CONSENT_REVOKED') await tx.essays.clearTranscript(message.aggregateId, now);
      const essay = await tx.essays.fail(message.aggregateId, failureCode, now);
      if (!essay) return null;
      await tx.essayQuota.release(essay.userId, essay.quotaPeriod);
      const envelope = {
        version: 1,
        occurredAt: now.toISOString(),
        aggregateId: essay.id,
        aggregateVersion: essay.version,
        correlationId: message.correlationId,
        causationId: message.eventId,
      };
      await tx.outbox.add({
        ...envelope,
        eventId: deps.newId(),
        type: 'EssayCorrectionFailed',
        payload: { essayId: essay.id, userId: essay.userId, failureCode },
      });
      if (deadLetter !== null) {
        await tx.outbox.add({
          ...envelope,
          eventId: deps.newId(),
          type: 'MessageDeadLettered',
          payload: { queue: CONSUMER, jobId: delivery.jobId, attempts: delivery.attemptsMade + 1, error: deadLetter, original: message },
        });
      }
      return essay;
    });
    if (failed) await removeImages(failed, message);
  }

  async function failPermanently(delivery: Delivery, message: EssaySubmitted, failureCode: EssayFailureCode, reason: string): Promise<never> {
    await recordFailure(delivery, message, failureCode, reason);
    deps.logger.warn({ correlationId: message.correlationId, eventId: message.eventId, failureCode }, 'Correção encerrada com falha permanente');
    throw new PermanentFailure(reason);
  }

  // Registrado também quando a saída é inválida, porque a chamada foi cobrada. Enquanto o passo não
  // termina, cada linha de ai_usage dele é uma resposta que não pôde ser usada: a contagem limita as
  // saídas inválidas, sem contar tempos limite e erros 5xx.
  async function recordUsage(tx: Tx, essayId: string, step: AiStep, delivery: Delivery, output: AiOutput, promptVersion: string) {
    await tx.aiUsage.record({
      essayId,
      step,
      attempt: delivery.attemptsMade + 1,
      model: output.model,
      promptVersion,
      ...output.usage,
      costUsd: aiCostUsd(output.usage, deps.prices),
    });
    return tx.aiUsage.countForEssay(essayId, step);
  }

  /** Logo antes de cada chamada à IA: depois do envio, o aluno pode ter retirado a autorização ou pedido a exclusão da conta. */
  async function assertStillAuthorized(userId: string) {
    const authorized = await deps.uow.run(
      async (tx) => (await tx.accounts.isActive(userId)) && !isConsentWithdrawn(await tx.consents.latest(userId, 'essay_ai')),
    );
    if (!authorized) throw new ExpectedFailure('CONSENT_REVOKED', 'Autorização da IA revogada');
  }

  async function transcribe(delivery: Delivery, essay: EssayRecord): Promise<string> {
    if (essay.pageCount === null) throw new MissingInput('Redação sem páginas');
    const pages: Uint8Array[] = [];
    for (const page of essayPages(essay.userId, essay.id, essay.pageCount)) {
      const image = await deps.images.read(page);
      if (!image) throw new MissingInput(`Página ${page.page} ausente no armazenamento`);
      if (!isJpeg(image)) throw new ExpectedFailure('IMAGE_UNREADABLE', `Página ${page.page} não é JPEG`);
      pages.push(image);
    }

    const { promptVersion, parse, maxChars, maxIllegibleRatio } = deps.transcription;
    await assertStillAuthorized(essay.userId);
    const output = await deps.ai.transcribeEssay({ pages, promptVersion }, { signal: AbortSignal.timeout(deps.timeoutMs) });

    const parsed = parse(output.raw);
    const verdict = parsed && assessTranscription(parsed, maxIllegibleRatio);
    const usable = verdict?.ok && verdict.text.length <= maxChars ? verdict.text : null;
    // A transcrição entra na mesma transação do custo: uma nova tentativa vai direto à correção.
    const responses = await deps.uow.run(async (tx) => {
      const count = await recordUsage(tx, essay.id, 'transcription', delivery, output, promptVersion);
      if (usable !== null) await tx.essays.saveTranscript(essay.id, usable, deps.now());
      return count;
    });

    if (usable !== null) return usable;
    if (verdict?.ok === false) {
      throw verdict.reason === 'no-text'
        ? new ExpectedFailure('NO_ESSAY_TEXT', 'Nenhum texto na folha')
        : new ExpectedFailure('IMAGE_UNREADABLE', 'Folha ilegível');
    }
    throw new InvalidAiOutput(responses >= deps.maxInvalidOutputAttempts);
  }

  /** Grava o resultado, devolve a cota quando for o caso e apaga as fotos. */
  async function complete(message: EssaySubmitted, essayId: string, outcome: EssayOutcome) {
    const now = deps.now();
    const completed = await deps.uow.run(async (tx) => {
      if (!(await tx.processedEvents.claim(CONSUMER, message.eventId))) return null;
      const essay = await tx.essays.complete(essayId, outcome, now);
      if (!essay) return null;
      if (outcome.quotaRefunded) await tx.essayQuota.release(essay.userId, essay.quotaPeriod);
      await tx.outbox.add({
        eventId: deps.newId(),
        type: 'EssayCorrected',
        version: 1,
        occurredAt: now.toISOString(),
        aggregateId: essay.id,
        aggregateVersion: essay.version,
        correlationId: message.correlationId,
        causationId: message.eventId,
        payload: { essayId: essay.id, userId: essay.userId },
      });
      return essay;
    });
    if (!completed) return;
    await removeImages(completed, message);
    deps.logger.info({ correlationId: message.correlationId, eventId: message.eventId }, 'Redação corrigida');
  }

  async function correct(delivery: Delivery, message: EssaySubmitted) {
    const pending = await deps.uow.run(async (tx) => {
      const essay = await tx.essays.find(message.aggregateId);
      if (!essay) return null;
      const settled = essay.status !== 'processing' || (await tx.processedEvents.has(CONSUMER, message.eventId));
      return { essay, settled, theme: essay.themeId === null ? null : await tx.essayThemes.find(essay.themeId) };
    });
    if (!pending) return;
    const { essay, settled, theme } = pending;
    if (settled) {
      // O Worker pode ter caído entre gravar o resultado e apagar as fotos: a reentrega só repete a exclusão.
      await removeImages(essay, message);
      return;
    }
    if (!theme) throw new MissingInput('Tema da redação não encontrado');

    const rubric = theme.exam === deps.correction.exam ? rubricFor(theme.exam) : null;
    if (!rubric) throw new MissingInput(`Sem correção configurada para ${theme.exam}`);

    const essayText = essay.text ?? (await transcribe(delivery, essay));
    // Pode ser uma foto incompleta: o aluno vê o resultado e a cota volta, sem o custo da correção.
    if (isTooShort(rubric, essayText)) {
      await complete(message, essay.id, { result: tooShortResult(rubric), promptVersion: null, model: null, quotaRefunded: true });
      return;
    }

    const { promptVersion, parse } = deps.correction;
    await assertStillAuthorized(essay.userId);
    const output = await deps.ai.correctEssay({ essayText, theme, promptVersion }, { signal: AbortSignal.timeout(deps.timeoutMs) });
    const responses = await deps.uow.run((tx) => recordUsage(tx, essay.id, 'correction', delivery, output, promptVersion));

    const grading = parse(output.raw);
    if (!grading) throw new InvalidAiOutput(responses >= deps.maxInvalidOutputAttempts);

    const result = gradingResult(rubric, grading, essayText);
    await complete(message, essay.id, { result, promptVersion, model: output.model, quotaRefunded: result.zeroReason === 'TOO_SHORT' });
  }

  return async (delivery) => {
    const { message } = delivery;
    if (message.type !== 'EssaySubmitted') throw new PermanentFailure(`Evento inesperado: ${message.type}`);
    const attempt = delivery.attemptsMade + 1;
    const isLastAttempt = attempt >= delivery.maxAttempts;
    try {
      await correct(delivery, message);
    } catch (err) {
      // Depende só do aluno, como fotografar de novo: o job termina bem e não gera alerta na dead-letter.
      if (err instanceof ExpectedFailure) {
        await recordFailure(delivery, message, err.failureCode, null);
        deps.logger.info({ correlationId: message.correlationId, eventId: message.eventId, failureCode: err.failureCode }, 'Redação encerrada sem correção');
        return;
      }
      // Erros comuns são transitórios: o BullMQ repete com backoff. As falhas abaixo encerram o job.
      if (err instanceof PermanentAiError) await failPermanently(delivery, message, 'AI_REJECTED', err.message);
      if (err instanceof InvalidAiOutput && (err.final || isLastAttempt)) {
        await failPermanently(delivery, message, 'AI_INVALID_OUTPUT', err.message);
      }
      if (err instanceof MissingInput || isLastAttempt) {
        await failPermanently(delivery, message, 'PROCESSING_FAILED', err instanceof Error ? err.message : 'erro desconhecido');
      }
      throw err;
    }
  };
}
