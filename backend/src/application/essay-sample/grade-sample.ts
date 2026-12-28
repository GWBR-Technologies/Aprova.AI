import { setTimeout as wait } from 'node:timers/promises';

import { type EssayGrading, gradingResult, isTooShort, tooShortResult } from '../../domain/essay/grading.ts';
import type { ScoredEssay } from '../../domain/essay/grading-comparison.ts';
import type { Rubric } from '../../domain/essay/rubric.ts';
import { assessTranscription } from '../../domain/essay/transcription.ts';
import { type AiOutput, type AiPort, PermanentAiError, TransientAiError } from '../ports/ai.port.ts';
import type { EssayThemeRecord } from '../ports/essay-theme.port.ts';

export type SampleEssay = {
  id: string;
  theme: EssayThemeRecord;
  /** Fotos, como no app, ou o texto já digitado, que mede só a correção. */
  source: { kind: 'pages'; read: () => Promise<Uint8Array[]> } | { kind: 'text'; text: string };
  grader: Record<string, number>;
};

type Deps = {
  ai: AiPort;
  rubric: Rubric;
  correction: { promptVersion: string; parse: (raw: unknown) => EssayGrading | null };
  transcription: {
    promptVersion: string;
    parse: (raw: unknown) => { readable: boolean; lines: string[] } | null;
    maxChars: number;
    maxIllegibleRatio: number;
  };
  timeoutMs: number;
  /** Respostas fora do esquema aceitas em cada passo, como no Worker. */
  maxInvalidOutputAttempts: number;
  /** Uma espera por nova tentativa depois de uma falha transitória. */
  retryDelaysMs: number[];
  onOutput: (output: AiOutput) => void;
  onEssay: (id: string) => void;
};

export type SampleReport = { scored: ScoredEssay[]; leftOut: { id: string; reason: string }[] };

/** A redação fica fora da comparação, e as outras continuam. */
class NotGraded extends Error {}

/**
 * Corrige cada redação da amostra pelas mesmas regras do Worker, sem banco nem fila: nada é gravado.
 * Se o provedor continuar fora do ar depois das tentativas, para ali e devolve o que já foi pago.
 */
export function makeGradeSample(deps: Deps) {
  async function call(request: (signal: AbortSignal) => Promise<AiOutput>): Promise<AiOutput> {
    for (const delay of [...deps.retryDelaysMs, null]) {
      try {
        const output = await request(AbortSignal.timeout(deps.timeoutMs));
        deps.onOutput(output);
        return output;
      } catch (err) {
        if (err instanceof PermanentAiError) throw new NotGraded(err.message);
        if (!(err instanceof TransientAiError) || delay === null) throw err;
        await wait(delay);
      }
    }
    throw new Error('sem tentativas');
  }

  async function callUntilValid<T>(request: (signal: AbortSignal) => Promise<AiOutput>, parse: (raw: unknown) => T | null): Promise<T> {
    for (let attempt = 0; attempt < deps.maxInvalidOutputAttempts; attempt++) {
      const parsed = parse((await call(request)).raw);
      if (parsed !== null) return parsed;
    }
    throw new NotGraded('a IA respondeu fora do formato');
  }

  async function transcribe(pages: Uint8Array[]): Promise<string> {
    const { promptVersion, parse, maxChars, maxIllegibleRatio } = deps.transcription;
    const verdict = await callUntilValid(
      (signal) => deps.ai.transcribeEssay({ pages, promptVersion }, { signal }),
      (raw) => {
        const parsed = parse(raw);
        const assessed = parsed && assessTranscription(parsed, maxIllegibleRatio);
        return assessed?.ok && assessed.text.length > maxChars ? null : assessed;
      },
    );
    if (!verdict.ok) throw new NotGraded(verdict.reason === 'no-text' ? 'nenhum texto na folha' : 'folha ilegível');
    return verdict.text;
  }

  async function grade({ theme, source }: SampleEssay): Promise<Record<string, number>> {
    const essayText = source.kind === 'text' ? source.text : await transcribe(await source.read());
    const { promptVersion, parse } = deps.correction;
    const result = isTooShort(deps.rubric, essayText)
      ? tooShortResult(deps.rubric)
      : gradingResult(
          deps.rubric,
          await callUntilValid((signal) => deps.ai.correctEssay({ essayText, theme, promptVersion }, { signal }), parse),
          essayText,
        );
    return Object.fromEntries(result.criteria.map(({ id, score }) => [id, score]));
  }

  return async (essays: SampleEssay[]): Promise<SampleReport> => {
    const report: SampleReport = { scored: [], leftOut: [] };
    for (const [index, essay] of essays.entries()) {
      deps.onEssay(essay.id);
      try {
        report.scored.push({ id: essay.id, grader: essay.grader, ai: await grade(essay) });
      } catch (err) {
        if (err instanceof NotGraded) {
          report.leftOut.push({ id: essay.id, reason: err.message });
          continue;
        }
        if (!(err instanceof TransientAiError)) throw err;
        report.leftOut.push({ id: essay.id, reason: err.message }, ...essays.slice(index + 1).map(({ id }) => ({ id, reason: 'não enviada' })));
        break;
      }
    }
    return report;
  };
}
