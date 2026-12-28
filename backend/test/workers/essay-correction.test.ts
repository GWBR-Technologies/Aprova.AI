import { randomUUID } from 'node:crypto';

import pino from 'pino';
import { describe, expect, it } from 'vitest';

import { makeSubmitEssayHandler } from '../../src/application/commands/submit-essay.handler.ts';
import { type AiOutput, type AiPort, PermanentAiError, TransientAiError } from '../../src/application/ports/ai.port.ts';
import { EssayImagesUnavailable } from '../../src/application/ports/essay-image.port.ts';
import { PermanentFailure } from '../../src/application/ports/queue.port.ts';
import type { EssayGrading } from '../../src/domain/essay/grading.ts';
import { aiCostUsd, makeEssayCorrectionProcessor } from '../../src/workers/essay-correction/essay-correction.worker.ts';
import { EXAMPLE_LINES, exampleGrading, exampleResult, testCorrection, testTranscription } from '../support/essay-ai.ts';
import { jpeg, memoryEssayImages } from '../support/essay-images.ts';
import { memoryStore, TEST_ESSAY_RULES } from '../support/memory-store.ts';

// IA falsa e determinística: um dublê de teste, não dado de produto (§17 do guia).
const usage = { inputTokens: 3_500, cachedInputTokens: 1_500, outputTokens: 1_000 };
const graded = (over: Partial<EssayGrading> = {}): AiOutput => ({ raw: exampleGrading(over), model: 'modelo-de-teste', usage });
const validOutput = graded();
const transcribed = (lines: string[], readable = true): AiOutput => ({ raw: { readable, lines }, model: 'modelo-de-teste', usage });

type Step = AiOutput | Error | (() => AiOutput);
function scripted(steps: Step[]) {
  let calls = 0;
  return {
    calls: () => calls,
    next() {
      const step = steps[Math.min(calls, steps.length - 1)]!;
      calls += 1;
      if (step instanceof Error) throw step;
      return typeof step === 'function' ? step() : step;
    },
  };
}

async function setup(corrections: Step[], transcriptions: Step[] = [transcribed(EXAMPLE_LINES)], pageCount = 2) {
  const now = new Date('2026-10-31T12:00:00Z');
  const store = memoryStore(() => now);
  const storage = memoryEssayImages();
  store.setPlan('user-1', 'PREMIUM');
  store.acceptAi('user-1');
  const themeId = store.addTheme();
  const essayId = randomUUID();
  storage.upload('user-1', essayId, pageCount);
  await makeSubmitEssayHandler({
    uow: store.uow,
    images: storage.images,
    now: () => now,
    newId: randomUUID,
    rules: TEST_ESSAY_RULES,
    maxImageBytes: 100,
  })('user-1', { commandId: randomUUID(), issuedAt: now.toISOString(), payload: { essayId, themeId, pageCount } });

  const message = store.state.outbox[0]!.message;
  const correction = scripted(corrections);
  const transcription = scripted(transcriptions);
  const seen: { pages?: Uint8Array[]; essayText?: string; themeId?: string } = {};
  const ai: AiPort = {
    async transcribeEssay({ pages }) {
      seen.pages = pages;
      return transcription.next();
    },
    async correctEssay({ essayText, theme }) {
      Object.assign(seen, { essayText, themeId: theme.id });
      return correction.next();
    },
  };
  const process = makeEssayCorrectionProcessor({
    uow: store.uow,
    ai,
    images: storage.images,
    logger: pino({ level: 'silent' }),
    now: () => new Date('2026-10-31T12:01:00Z'),
    newId: randomUUID,
    correction: testCorrection,
    transcription: testTranscription,
    prices: { inputPerM: 1, cachedInputPerM: 0.05, outputPerM: 5 },
    timeoutMs: 1_000,
    maxInvalidOutputAttempts: 2,
  });
  return {
    store,
    storage,
    essayId,
    themeId,
    seen,
    correction,
    transcription,
    essay: () => store.state.essays.get(essayId),
    quota: () => store.state.quota.get('user-1|2026-10'),
    deliver: (attemptsMade: number) => process({ jobId: 'job-1', message, attemptsMade, maxAttempts: 5 }),
    outboxTypes: () => store.state.outbox.map((r) => r.message.type),
  };
}

describe('Worker de correção de redação', () => {
  it('transcreve, corrige, publica EssayCorrected, mantém a cota e apaga as fotos', async () => {
    const t = await setup([validOutput]);
    await t.deliver(0);

    expect(t.essay()).toMatchObject({ status: 'completed', version: 2, promptVersion: 'teste-v1', model: 'modelo-de-teste', text: EXAMPLE_LINES.join('\n'), result: exampleResult });
    expect(t.outboxTypes()).toEqual(['EssaySubmitted', 'EssayCorrected']);
    expect(t.store.state.outbox[1]?.message).toMatchObject({ aggregateVersion: 2 });
    expect(t.quota()).toBe(1);
    expect(t.store.state.aiUsage).toMatchObject([
      { step: 'transcription', promptVersion: 'transcricao-teste' },
      { step: 'correction', promptVersion: 'teste-v1' },
    ]);
    expect(t.storage.objects.size).toBe(0);
  });

  it('envia as páginas em ordem e repassa à correção o texto sem alteração, junto do tema', async () => {
    const t = await setup([validOutput]);
    await t.deliver(0);

    expect(t.seen.pages).toEqual([jpeg(1), jpeg(2)]);
    expect(t.seen.essayText).toBe(EXAMPLE_LINES.join('\n'));
    expect(t.seen.themeId).toBe(t.themeId);
  });

  it('corrige a redação enviada antes de o tema sair do ar', async () => {
    const t = await setup([validOutput]);
    t.store.state.content.essayThemes.get(t.themeId)!.status = 'withdrawn';
    await t.deliver(0);
    expect(t.essay()?.status).toBe('completed');
  });

  it('reentrega do evento já processado só repete a exclusão das fotos, sem chamar a IA', async () => {
    const t = await setup([validOutput]);
    await t.deliver(0);
    // Como se o Worker tivesse caído depois de gravar o resultado e antes de apagar.
    t.storage.upload('user-1', t.essayId, 2);
    await t.deliver(0);

    expect([t.transcription.calls(), t.correction.calls()]).toEqual([1, 1]);
    expect(t.outboxTypes()).toEqual(['EssaySubmitted', 'EssayCorrected']);
    expect(t.essay()?.version).toBe(2);
    expect(t.storage.objects.size).toBe(0);
  });

  it('correção que falha depois de transcrever tenta de novo sem transcrever outra vez', async () => {
    const t = await setup([new TransientAiError('429'), validOutput]);

    await expect(t.deliver(0)).rejects.toBeInstanceOf(TransientAiError);
    expect(t.essay()).toMatchObject({ status: 'processing', text: EXAMPLE_LINES.join('\n') });
    expect(t.storage.removals).toEqual([]);
    await t.deliver(1);
    expect(t.essay()?.status).toBe('completed');
    expect(t.transcription.calls()).toBe(1);
  });

  it.each([
    ['folha ilegível', transcribed([], false), 'IMAGE_UNREADABLE'],
    ['palavras ilegíveis demais', transcribed(['uma [ilegível] só']), 'IMAGE_UNREADABLE'],
    ['folha em branco', transcribed([]), 'NO_ESSAY_TEXT'],
  ])('%s: devolve a cota, apaga as fotos e não vai para a dead-letter', async (_, output, failureCode) => {
    const t = await setup([validOutput], [output]);
    await t.deliver(0);

    expect(t.essay()).toMatchObject({ status: 'failed', failureCode, quotaRefunded: true });
    expect(t.quota()).toBe(0);
    expect(t.outboxTypes()).toEqual(['EssaySubmitted', 'EssayCorrectionFailed']);
    expect(t.storage.objects.size).toBe(0);
    expect(t.correction.calls()).toBe(0);
  });

  it.each([
    ['antes da transcrição', 0],
    ['entre a transcrição e a correção', 1],
  ])('autorização revogada %s: não chama mais a IA, apaga fotos e transcrição e devolve a cota, sem alertar a operação', async (_, transcriptions) => {
    const t = await setup([validOutput], [
      () => {
        t.store.acceptAi('user-1', undefined, false);
        return transcribed(EXAMPLE_LINES);
      },
    ]);
    if (transcriptions === 0) t.store.acceptAi('user-1', undefined, false);
    await t.deliver(0);

    expect([t.transcription.calls(), t.correction.calls()]).toEqual([transcriptions, 0]);
    expect(t.essay()).toMatchObject({ status: 'failed', failureCode: 'CONSENT_REVOKED', text: null, quotaRefunded: true });
    expect(t.quota()).toBe(0);
    expect(t.storage.objects.size).toBe(0);
    expect(t.outboxTypes()).toEqual(['EssaySubmitted', 'EssayCorrectionFailed']);
    expect(t.store.state.outbox[1]?.message).toMatchObject({ payload: { failureCode: 'CONSENT_REVOKED' } });
  });

  it('revogação antes de uma nova tentativa da correção também interrompe', async () => {
    const t = await setup([new TransientAiError('tempo limite'), validOutput]);
    await expect(t.deliver(0)).rejects.toBeInstanceOf(TransientAiError);
    t.store.acceptAi('user-1', undefined, false);
    await t.deliver(1);

    expect(t.correction.calls()).toBe(1);
    expect(t.essay()?.failureCode).toBe('CONSENT_REVOKED');
    expect(t.quota()).toBe(0);
  });

  it('sem nenhum registro de autorização, como depois de apagar os dados do aluno, não chama a IA', async () => {
    const t = await setup([validOutput]);
    t.store.state.consents.length = 0;
    await t.deliver(0);
    expect([t.transcription.calls(), t.correction.calls()]).toEqual([0, 0]);
  });

  it('versão nova do texto ou aceite dado de novo depois de revogar não interrompem a correção', async () => {
    const newText = await setup([validOutput]);
    newText.store.acceptAi('user-1', 'versao-anterior');
    await newText.deliver(0);
    expect(newText.essay()?.status).toBe('completed');

    const again = await setup([validOutput]);
    again.store.acceptAi('user-1', undefined, false);
    again.store.acceptAi('user-1');
    await again.deliver(0);
    expect(again.essay()?.status).toBe('completed');
  });

  it('até 7 linhas: nota zero sem chamar a correção, com a cota devolvida e contada no teto do mês', async () => {
    const t = await setup([validOutput], [transcribed(EXAMPLE_LINES.slice(0, 8))]);
    await t.deliver(0);

    expect(t.essay()).toMatchObject({
      status: 'completed',
      result: { total: 0, zeroReason: 'TOO_SHORT' },
      promptVersion: null,
      model: null,
      quotaRefunded: true,
    });
    expect(t.correction.calls()).toBe(0);
    expect(t.quota()).toBe(0);
    expect(t.outboxTypes()).toEqual(['EssaySubmitted', 'EssayCorrected']);
    expect(t.storage.objects.size).toBe(0);
    await expect(t.store.uow.run((tx) => tx.essays.countUnspent('user-1', '2026-10'))).resolves.toBe(1);

    await t.deliver(0);
    expect(t.quota()).toBe(0);
  });

  it('linhas copiadas do apoio também podem deixar o texto insuficiente, com a cota devolvida', async () => {
    const t = await setup([graded({ copiedLines: [EXAMPLE_LINES[4]!] })]);
    await t.deliver(0);
    expect(t.essay()).toMatchObject({ status: 'completed', result: { zeroReason: 'TOO_SHORT' }, quotaRefunded: true, promptVersion: 'teste-v1' });
    expect(t.quota()).toBe(0);
  });

  it('fuga total ao tema: nota zero com a cota gasta', async () => {
    const zeros = { C1: 0, C2: 0, C3: 0, C4: 0, C5: 0 };
    const t = await setup([graded({ scores: zeros, zeroReason: 'OFF_TOPIC', comments: [] })]);
    await t.deliver(0);
    expect(t.essay()).toMatchObject({ status: 'completed', result: { total: 0, zeroReason: 'OFF_TOPIC' }, quotaRefunded: false });
    expect(t.quota()).toBe(1);
  });

  it('sem correção configurada para o vestibular do tema, encerra sem chamar a IA', async () => {
    const t = await setup([validOutput]);
    t.store.state.content.essayThemes.get(t.themeId)!.exam = 'fuvest';
    await expect(t.deliver(0)).rejects.toBeInstanceOf(PermanentFailure);
    expect(t.essay()).toMatchObject({ status: 'failed', failureCode: 'PROCESSING_FAILED' });
    expect(t.transcription.calls()).toBe(0);
  });

  it('arquivo que não é JPEG falha sem gastar chamada de IA', async () => {
    const t = await setup([validOutput]);
    t.storage.put({ userId: 'user-1', essayId: t.essayId, page: 2 }, new TextEncoder().encode('%PDF-1.7'));
    await t.deliver(0);

    expect(t.essay()).toMatchObject({ status: 'failed', failureCode: 'IMAGE_UNREADABLE' });
    expect(t.transcription.calls()).toBe(0);
  });

  it('página ausente no armazenamento encerra como PROCESSING_FAILED, sem repetir', async () => {
    const t = await setup([validOutput]);
    t.storage.objects.clear();
    await expect(t.deliver(0)).rejects.toBeInstanceOf(PermanentFailure);
    expect(t.essay()).toMatchObject({ status: 'failed', failureCode: 'PROCESSING_FAILED' });
    expect(t.quota()).toBe(0);
  });

  it('armazenamento fora do ar é transitório', async () => {
    const t = await setup([validOutput]);
    t.storage.setDown(true);
    await expect(t.deliver(0)).rejects.toBeInstanceOf(EssayImagesUnavailable);
    expect(t.essay()?.status).toBe('processing');

    t.storage.setDown(false);
    await t.deliver(1);
    expect(t.essay()?.status).toBe('completed');
  });

  it('não conseguir apagar as fotos não desfaz a correção', async () => {
    const t = await setup([validOutput]);
    t.storage.images.remove = async () => {
      throw new EssayImagesUnavailable();
    };
    await t.deliver(0);
    expect(t.essay()?.status).toBe('completed');
  });

  it.each([
    ['fora do esquema', { ...validOutput, raw: 'texto livre' }],
    ['acima do limite de caracteres', transcribed(['x'.repeat(1_001)])],
  ])('transcrição %s repete uma vez e depois falha', async (_, invalid) => {
    const t = await setup([validOutput], [invalid]);
    await expect(t.deliver(0)).rejects.not.toBeInstanceOf(PermanentFailure);
    await expect(t.deliver(1)).rejects.toBeInstanceOf(PermanentFailure);
    expect(t.essay()).toMatchObject({ status: 'failed', failureCode: 'AI_INVALID_OUTPUT', text: null });
  });

  it('saída inválida repete uma vez e depois falha devolvendo a cota e indo para a dead-letter', async () => {
    const t = await setup([{ ...validOutput, raw: 'texto livre' }]);

    // A linha da transcrição em ai_usage não conta como saída inválida da correção.
    await expect(t.deliver(0)).rejects.not.toBeInstanceOf(PermanentFailure);
    await expect(t.deliver(1)).rejects.toBeInstanceOf(PermanentFailure);

    expect(t.essay()).toMatchObject({ status: 'failed', failureCode: 'AI_INVALID_OUTPUT' });
    expect(t.quota()).toBe(0);
    expect(t.outboxTypes()).toEqual(['EssaySubmitted', 'EssayCorrectionFailed', 'MessageDeadLettered']);
    expect(t.store.state.aiUsage.map((u) => u.step)).toEqual(['transcription', 'correction', 'correction']);
    expect(t.storage.objects.size).toBe(0);
  });

  it('conta só saídas inválidas: tempo limite seguido de saída inválida ainda repete', async () => {
    const t = await setup([new TransientAiError('timeout'), { ...validOutput, raw: 'texto livre' }, validOutput]);

    await expect(t.deliver(0)).rejects.toBeInstanceOf(TransientAiError);
    await expect(t.deliver(1)).rejects.not.toBeInstanceOf(PermanentFailure);
    await t.deliver(2);

    expect(t.essay()?.status).toBe('completed');
  });

  it('conteúdo recusado pela IA falha na hora, sem novas tentativas', async () => {
    const t = await setup([new PermanentAiError('recusado')]);

    await expect(t.deliver(0)).rejects.toBeInstanceOf(PermanentFailure);
    expect(t.essay()).toMatchObject({ status: 'failed', failureCode: 'AI_REJECTED' });
    expect(t.quota()).toBe(0);
  });

  it('esgota as tentativas com erro transitório e encerra como PROCESSING_FAILED', async () => {
    const t = await setup([new TransientAiError('timeout')]);

    await expect(t.deliver(4)).rejects.toBeInstanceOf(PermanentFailure);
    expect(t.essay()).toMatchObject({ status: 'failed', failureCode: 'PROCESSING_FAILED' });
  });

  it('a devolução da cota nunca deixa o contador negativo', async () => {
    const t = await setup([new PermanentAiError('recusado')]);
    t.store.state.quota.set('user-1|2026-10', 0);

    await expect(t.deliver(0)).rejects.toBeInstanceOf(PermanentFailure);
    expect(t.quota()).toBe(0);
  });
});

describe('aiCostUsd', () => {
  it('aplica os preços por milhão de tokens separando a entrada em cache', () => {
    expect(aiCostUsd(usage, { inputPerM: 1, cachedInputPerM: 0.05, outputPerM: 5 })).toBeCloseTo(0.007075, 6);
  });
});
