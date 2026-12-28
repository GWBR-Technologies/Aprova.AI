import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';

import { z } from 'zod';

import { FAKE_AI_KEY } from '../../src/bootstrap/ai.ts';
import { ILLEGIBLE } from '../../src/domain/essay/transcription.ts';

// Imita só o que o adaptador usa da API Responses: transcrição e correção. Nada aqui é avaliação de
// verdade, e os textos dizem isso, para um resultado simulado nunca passar por real. Fica fora de src/,
// então não entra na imagem de produção. O conteúdo recebido não é guardado nem impresso.

export const FAKE_AI_MODEL = 'ia-simulada';
const MAX_BODY_BYTES = 64 * 1024 * 1024; // 4 páginas de 8 MiB em base64, com folga
const LINES_PER_PAGE = 10;

const FAILURES = ['refusal', 'invalid', 'bad-request', 'bad-key', 'rate-limit', 'server-error'] as const;
const step = <const T extends readonly string[]>(outcomes: T) =>
  z.strictObject({
    outcome: z.enum(['ok', ...outcomes, ...FAILURES]),
    /** Espera antes de responder. Acima de AI_TIMEOUT_MS, o Worker desiste da chamada. */
    delayMs: z.int().min(0).max(600_000).default(0),
    /** Número de chamadas em que vale; depois volta ao normal. Sem ele, vale até ser trocado. */
    times: z.int().positive().optional(),
  });

const scenarioSchema = z.strictObject({
  transcription: step(['unreadable', 'illegible', 'empty', 'short']).optional(),
  correction: step(['zero']).optional(),
});
export type FakeAiScenario = z.input<typeof scenarioSchema>;
type Scenario = z.output<typeof scenarioSchema>;
type Step = keyof Scenario;

const FAILURE_STATUS: Record<string, number> = { 'bad-request': 400, 'bad-key': 401, 'rate-limit': 429, 'server-error': 500 };

const pageLines = (page: number) =>
  Array.from({ length: LINES_PER_PAGE }, (_, line) => `Página ${page}, linha ${line + 1} da redação simulada.`);

function transcription(outcome: string, pages: number) {
  const lines = Array.from({ length: pages }, (_, index) => pageLines(index + 1)).flat();
  switch (outcome) {
    case 'unreadable':
      return { readable: false, lines: [] };
    case 'illegible':
      return { readable: true, lines: lines.map((line) => `${ILLEGIBLE} ${line}`) };
    case 'empty':
      return { readable: true, lines: [] };
    case 'short':
      return { readable: true, lines: lines.slice(0, 3) };
    default:
      return { readable: true, lines };
  }
}

function grading(outcome: string, essay: string) {
  if (outcome === 'zero') {
    return { scores: { C1: 0, C2: 0, C3: 0, C4: 0, C5: 0 }, zeroReason: 'OFF_TOPIC', copiedLines: [], comments: [] };
  }
  const quote = essay.split('\n').find((line) => line.trim())?.trim().slice(0, 300);
  return {
    scores: { C1: 160, C2: 120, C3: 120, C4: 160, C5: 80 },
    zeroReason: null,
    copiedLines: [],
    comments: quote ? [{ criterionId: 'C1', quote, text: 'Comentário simulado: nenhuma IA avaliou este texto.' }] : [],
  };
}

const JPEG_PREFIX = 'data:image/jpeg;base64,/9j/'; // os três primeiros bytes de todo JPEG
const requestSchema = z.object({
  model: z.string().min(1),
  store: z.literal(false),
  instructions: z.string().min(1),
  text: z.object({ format: z.object({ type: z.literal('json_schema'), strict: z.literal(true), name: z.string(), schema: z.object({}) }) }),
  input: z.union([
    z.string().transform((raw, ctx) => {
      const essay = z.object({ redacao: z.string().min(1) }).safeParse(safeJson(raw));
      if (essay.success) return { step: 'correction' as const, essay: essay.data.redacao };
      ctx.addIssue('entrada da correção sem redação');
      return z.NEVER;
    }),
    z
      .tuple([
        z.object({
          role: z.literal('user'),
          content: z.array(z.object({ type: z.literal('input_image'), image_url: z.string().startsWith(JPEG_PREFIX) })).min(1),
        }),
      ])
      .transform(([message]) => ({ step: 'transcription' as const, pages: message.content.length })),
  ]),
});

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error('corpo grande demais');
    chunks.push(chunk);
  }
  return safeJson(Buffer.concat(chunks).toString('utf8'));
}

// Consumo zero, para o custo e o orçamento do ambiente não registrarem um gasto que não existiu.
const response = (content: object) => ({
  id: 'resp_simulada',
  object: 'response',
  status: 'completed',
  model: FAKE_AI_MODEL,
  output: [{ type: 'message', role: 'assistant', id: 'msg_simulada', status: 'completed', content: [content] }],
  usage: { input_tokens: 0, input_tokens_details: { cached_tokens: 0 }, output_tokens: 0, output_tokens_details: { reasoning_tokens: 0 }, total_tokens: 0 },
});

const error = (message: string) => ({ error: { message, type: 'simulado' } });

/** Sobe só em 127.0.0.1. Com a porta 0, o sistema escolhe uma livre. */
export async function startFakeAi(options: { port?: number; onCall?: (step: Step, outcome: string) => void } = {}) {
  let scenario: Scenario = {};
  const calls = { transcription: 0, correction: 0 };

  function takeOutcome(current: Step) {
    const planned = scenario[current];
    if (!planned) return { outcome: 'ok', delayMs: 0 };
    if (planned.times !== undefined && --planned.times === 0) delete scenario[current];
    return planned;
  }

  async function respond(req: IncomingMessage): Promise<{ status: number; body: object }> {
    const route = `${req.method} ${req.url}`;
    if (route === 'GET /scenario') return { status: 200, body: { scenario, calls } };
    if (route === 'PUT /scenario') {
      const parsed = scenarioSchema.safeParse(await readBody(req));
      if (!parsed.success) return { status: 400, body: error(z.prettifyError(parsed.error)) };
      scenario = parsed.data;
      calls.transcription = calls.correction = 0;
      return { status: 200, body: { scenario, calls } };
    }
    if (route !== 'POST /v1/responses') return { status: 404, body: error('rota não simulada') };

    if (req.headers.authorization !== `Bearer ${FAKE_AI_KEY}`) return { status: 401, body: error('chave recusada') };
    const parsed = requestSchema.safeParse(await readBody(req));
    // Só os caminhos: a mensagem não pode repetir o conteúdo da redação.
    if (!parsed.success) return { status: 400, body: error(`requisição inválida: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')}`) };

    const { input } = parsed.data;
    calls[input.step] += 1;
    const { outcome, delayMs } = takeOutcome(input.step);
    options.onCall?.(input.step, outcome);
    if (delayMs) await wait(delayMs, undefined, { ref: false });

    const status = FAILURE_STATUS[outcome];
    if (status) return { status, body: error('falha simulada') };
    if (outcome === 'refusal') return { status: 200, body: response({ type: 'refusal', refusal: 'Recusa simulada.' }) };
    const output =
      outcome === 'invalid'
        ? { simulado: true }
        : input.step === 'transcription'
          ? transcription(outcome, input.pages)
          : grading(outcome, input.essay);
    return { status: 200, body: response({ type: 'output_text', text: JSON.stringify(output), annotations: [] }) };
  }

  const server = createServer((req, res) => {
    respond(req)
      .catch(() => ({ status: 413, body: error('corpo recusado') }))
      .then(({ status, body }) => {
        res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
      });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, '127.0.0.1', resolve);
  });

  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    origin,
    /** Valor de AI_FAKE_URL. */
    baseURL: `${origin}/v1`,
    calls,
    setScenario(next: FakeAiScenario) {
      scenario = scenarioSchema.parse(next);
      calls.transcription = calls.correction = 0;
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
