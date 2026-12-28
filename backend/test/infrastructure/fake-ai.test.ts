import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { PermanentAiError, TransientAiError } from '../../src/application/ports/ai.port.ts';
import { FAKE_AI_KEY } from '../../src/bootstrap/ai.ts';
import { gradingResult, isTooShort } from '../../src/domain/essay/grading.ts';
import { ENEM_RUBRIC } from '../../src/domain/essay/rubric.ts';
import { assessTranscription } from '../../src/domain/essay/transcription.ts';
import { openAiAdapter } from '../../src/infrastructure/ai/openai.ai.adapter.ts';
import { enemV1 } from '../../src/infrastructure/ai/prompts/essay-correction.enem-v1.ts';
import { essayCorrectionPrompts } from '../../src/infrastructure/ai/prompts/essay-correction.prompt.ts';
import { CURRENT_TRANSCRIPTION_PROMPT, essayTranscriptionPrompts } from '../../src/infrastructure/ai/prompts/essay-transcription.prompt.ts';
import { FAKE_AI_MODEL, type FakeAiScenario, startFakeAi } from '../fake-ai/server.ts';
import { exampleTheme } from '../support/content-memory-store.ts';

// O servidor simulado é usado pelo adaptador e pelos esquemas verdadeiros: se um deles mudar, aparece aqui.
let fake: Awaited<ReturnType<typeof startFakeAi>>;
const theme = exampleTheme({ id: randomUUID(), title: 'Tema de teste' });
const page = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]);

beforeAll(async () => {
  fake = await startFakeAi();
});
beforeEach(() => fake.setScenario({}));
afterAll(() => fake.close());

const adapter = (apiKey = FAKE_AI_KEY) =>
  openAiAdapter({ apiKey, model: 'qualquer', timeoutMs: 2_000, baseURL: fake.baseURL, prompts: essayCorrectionPrompts, transcriptionPrompts: essayTranscriptionPrompts });
const transcribe = (pages = [page], timeoutMs = 2_000) =>
  adapter().transcribeEssay({ pages, promptVersion: CURRENT_TRANSCRIPTION_PROMPT.version }, { signal: AbortSignal.timeout(timeoutMs) });
const correct = (essayText: string, apiKey?: string) =>
  adapter(apiKey).correctEssay({ essayText, theme, promptVersion: enemV1.version }, { signal: AbortSignal.timeout(2_000) });
const lines = async (pages?: (typeof page)[]) => CURRENT_TRANSCRIPTION_PROMPT.resultSchema.parse((await transcribe(pages)).raw);

describe('servidor simulado da IA', () => {
  it('transcreve todas as páginas e corrige o texto, sem consumo e dizendo que é simulado', async () => {
    const transcription = await lines([page, page]);
    const verdict = assessTranscription(transcription, 0.1);
    if (!verdict.ok) throw new Error('transcrição recusada');
    expect(transcription.lines).toHaveLength(20);
    expect(isTooShort(ENEM_RUBRIC, verdict.text)).toBe(false);

    const output = await correct(verdict.text);
    expect(output).toMatchObject({ model: FAKE_AI_MODEL, usage: { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 } });
    const result = gradingResult(ENEM_RUBRIC, enemV1.gradingSchema.parse(output.raw), verdict.text);
    expect(result).toMatchObject({ total: 640, strongestCriterionId: 'C1', weakestCriterionId: 'C5', zeroReason: null });
    expect(result.comments).toEqual([{ criterionId: 'C1', start: 0, end: transcription.lines[0]?.length, text: expect.stringContaining('simulado') }]);
    expect(fake.calls).toEqual({ transcription: 1, correction: 1 });
  });

  it('imita as transcrições que encerram a redação sem correção', async () => {
    const verdictFor = async (outcome: NonNullable<FakeAiScenario['transcription']>['outcome']) => {
      fake.setScenario({ transcription: { outcome } });
      return assessTranscription(await lines(), 0.1);
    };
    expect(await verdictFor('unreadable')).toEqual({ ok: false, reason: 'unreadable' });
    expect(await verdictFor('illegible')).toEqual({ ok: false, reason: 'unreadable' });
    expect(await verdictFor('empty')).toEqual({ ok: false, reason: 'no-text' });
    const short = await verdictFor('short');
    expect(short.ok && isTooShort(ENEM_RUBRIC, short.text)).toBe(true);
  });

  it('imita a redação anulada', async () => {
    fake.setScenario({ correction: { outcome: 'zero' } });
    expect(enemV1.gradingSchema.parse((await correct('texto')).raw)).toMatchObject({ zeroReason: 'OFF_TOPIC' });
  });

  it.each(['refusal', 'invalid'] as const)('devolve uma saída que os esquemas recusam: %s', async (outcome) => {
    fake.setScenario({ transcription: { outcome }, correction: { outcome } });
    expect(CURRENT_TRANSCRIPTION_PROMPT.resultSchema.safeParse((await transcribe()).raw).success).toBe(false);
    expect(enemV1.gradingSchema.safeParse((await correct('texto')).raw).success).toBe(false);
  });

  it.each([
    ['bad-request', PermanentAiError],
    ['bad-key', TransientAiError],
    ['rate-limit', TransientAiError],
    ['server-error', TransientAiError],
  ] as const)('imita o erro %s', async (outcome, kind) => {
    fake.setScenario({ correction: { outcome } });
    await expect(correct('texto')).rejects.toBeInstanceOf(kind);
  });

  it('falha só nas primeiras chamadas quando o cenário tem limite', async () => {
    fake.setScenario({ correction: { outcome: 'server-error', times: 2 } });
    await expect(correct('texto')).rejects.toThrow('status 500');
    await expect(correct('texto')).rejects.toThrow('status 500');
    await expect(correct('texto')).resolves.toMatchObject({ model: FAKE_AI_MODEL });
  });

  it('demora além do tempo limite', async () => {
    fake.setScenario({ transcription: { outcome: 'ok', delayMs: 5_000 } });
    await expect(transcribe([page], 50)).rejects.toThrow('tempo limite');
  });

  it('troca o cenário por HTTP e recusa um cenário desconhecido sem mudar o atual', async () => {
    const put = (body: unknown) => fetch(`${fake.origin}/scenario`, { method: 'PUT', body: JSON.stringify(body) });
    expect((await put({ correction: { outcome: 'zero' } })).status).toBe(200);
    expect((await put({ correction: { outcome: 'unreadable' } })).status).toBe(400);
    await correct('texto');
    const state = await fetch(`${fake.origin}/scenario`);
    expect(await state.json()).toEqual({ scenario: { correction: { outcome: 'zero', delayMs: 0 } }, calls: { transcription: 0, correction: 1 } });
  });

  it('recusa outra chave e o que a API verdadeira não aceitaria, sem repetir o conteúdo', async () => {
    await expect(correct('texto', 'outra-chave')).rejects.toThrow('status 401');
    await expect(transcribe([Uint8Array.from([1, 2, 3])])).rejects.toBeInstanceOf(PermanentAiError);
    const res = await fetch(`${fake.baseURL}/responses`, {
      method: 'POST',
      headers: { authorization: `Bearer ${FAKE_AI_KEY}` },
      body: JSON.stringify({ model: 'x', store: true, input: 'trecho particular' }),
    });
    expect(res.status).toBe(400);
    expect(await res.text()).not.toContain('particular');
    expect(fake.calls).toEqual({ transcription: 0, correction: 0 });
  });

  it('não entra na imagem de produção', () => {
    const dockerfile = readFileSync(new URL('../../Dockerfile', import.meta.url), 'utf8');
    const copied = [...dockerfile.matchAll(/^COPY (?!--from)(.+) \S+$/gm)].flatMap((match) => match[1]?.split(' ') ?? []);
    expect(copied).toEqual(['package.json', 'package-lock.json', 'package.json', 'src', 'migrations']);
  });
});
