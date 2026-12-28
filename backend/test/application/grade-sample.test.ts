import { randomUUID } from 'node:crypto';

import { describe, expect, it, vi } from 'vitest';

import { makeGradeSample, type SampleEssay } from '../../src/application/essay-sample/grade-sample.ts';
import { type AiOutput, type AiPort, PermanentAiError, TransientAiError } from '../../src/application/ports/ai.port.ts';
import { ENEM_RUBRIC } from '../../src/domain/essay/rubric.ts';
import { exampleTheme } from '../support/content-memory-store.ts';
import { EXAMPLE_LINES, exampleGrading, testCorrection, testTranscription } from '../support/essay-ai.ts';

const theme = exampleTheme({ id: randomUUID() });
const grader = { C1: 120, C2: 120, C3: 120, C4: 120, C5: 120 };
const page = Uint8Array.from([0xff, 0xd8, 0xff]);
const typed = (id: string, text = EXAMPLE_LINES.join('\n')): SampleEssay => ({ id, theme, grader, source: { kind: 'text', text } });
const photographed = (id: string): SampleEssay => ({ id, theme, grader, source: { kind: 'pages', read: async () => [page] } });

const output = (raw: unknown): AiOutput => ({ raw, model: 'falso', usage: { inputTokens: 1, cachedInputTokens: 0, outputTokens: 1 } });

function setup() {
  const ai = {
    transcribeEssay: vi.fn<AiPort['transcribeEssay']>(async () => output({ readable: true, lines: EXAMPLE_LINES })),
    correctEssay: vi.fn<AiPort['correctEssay']>(async () => output(exampleGrading())),
  };
  const onOutput = vi.fn();
  const gradeSample = makeGradeSample({
    ai,
    rubric: ENEM_RUBRIC,
    correction: testCorrection,
    transcription: testTranscription,
    timeoutMs: 1_000,
    maxInvalidOutputAttempts: 2,
    retryDelaysMs: [0, 0],
    onOutput,
    onEssay: () => {},
  });
  return { ai, onOutput, gradeSample };
}

describe('correção da amostra', () => {
  it('transcreve só as fotos e corrige o mesmo texto que o Worker corrigiria', async () => {
    const { ai, onOutput, gradeSample } = setup();
    const { scored, leftOut } = await gradeSample([photographed('r1'), typed('r2')]);

    expect(scored).toEqual(['r1', 'r2'].map((id) => ({ id, grader, ai: exampleGrading().scores })));
    expect(leftOut).toEqual([]);
    expect(ai.transcribeEssay).toHaveBeenCalledTimes(1);
    expect(ai.correctEssay.mock.calls.map(([input]) => input.essayText)).toEqual([EXAMPLE_LINES.join('\n'), EXAMPLE_LINES.join('\n')]);
    expect(onOutput).toHaveBeenCalledTimes(3);
  });

  it('dá zero ao texto de até 7 linhas sem chamar a correção', async () => {
    const { ai, gradeSample } = setup();
    const { scored } = await gradeSample([typed('r1', 'uma\nduas')]);
    expect(scored[0]?.ai).toEqual({ C1: 0, C2: 0, C3: 0, C4: 0, C5: 0 });
    expect(ai.correctEssay).not.toHaveBeenCalled();
  });

  it('deixa de fora a folha ilegível, a sem texto e a recusada, e segue com as outras', async () => {
    const { ai, gradeSample } = setup();
    ai.transcribeEssay.mockResolvedValueOnce(output({ readable: false, lines: [] })).mockResolvedValueOnce(output({ readable: true, lines: [] }));
    ai.correctEssay.mockRejectedValueOnce(new PermanentAiError('IA: requisição recusada com status 400'));
    const { scored, leftOut } = await gradeSample([photographed('r1'), photographed('r2'), photographed('r3'), typed('r4')]);
    expect(leftOut).toEqual([
      { id: 'r1', reason: 'folha ilegível' },
      { id: 'r2', reason: 'nenhum texto na folha' },
      { id: 'r3', reason: 'IA: requisição recusada com status 400' },
    ]);
    expect(scored.map((e) => e.id)).toEqual(['r4']);
  });

  it('repete a saída inválida uma vez, conta as duas chamadas e depois desiste', async () => {
    const { ai, onOutput, gradeSample } = setup();
    ai.correctEssay.mockResolvedValueOnce(output('nada')).mockResolvedValueOnce(output(exampleGrading()));
    expect((await gradeSample([typed('r1')])).scored).toHaveLength(1);
    expect(onOutput).toHaveBeenCalledTimes(2);

    ai.correctEssay.mockResolvedValue(output('nada'));
    expect((await gradeSample([typed('r2')])).leftOut).toEqual([{ id: 'r2', reason: 'a IA respondeu fora do formato' }]);
  });

  it('insiste na falha transitória e, se ela continuar, para sem perder o que já corrigiu', async () => {
    const { ai, gradeSample } = setup();
    ai.correctEssay.mockRejectedValueOnce(new TransientAiError('IA: status 500'));
    expect((await gradeSample([typed('r1')])).scored).toHaveLength(1);

    ai.correctEssay.mockClear();
    ai.correctEssay.mockResolvedValueOnce(output(exampleGrading())).mockRejectedValue(new TransientAiError('IA: status 503'));
    const { scored, leftOut } = await gradeSample([typed('r1'), typed('r2'), typed('r3')]);
    expect(scored.map((e) => e.id)).toEqual(['r1']);
    expect(leftOut).toEqual([
      { id: 'r2', reason: 'IA: status 503' },
      { id: 'r3', reason: 'não enviada' },
    ]);
    expect(ai.correctEssay).toHaveBeenCalledTimes(4);
  });
});
