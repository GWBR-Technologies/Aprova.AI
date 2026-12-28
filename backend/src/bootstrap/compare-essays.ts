import { makeGradeSample } from '../application/essay-sample/grade-sample.ts';
import type { AiOutput } from '../application/ports/ai.port.ts';
import { acceptance, compareGradings, type GradingComparison, MAX_MEAN_TOTAL_DIFFERENCE } from '../domain/essay/grading-comparison.ts';
import { rubricFor } from '../domain/essay/rubric.ts';
import { openAiAdapter } from '../infrastructure/ai/openai.ai.adapter.ts';
import { essayCorrectionPrompts } from '../infrastructure/ai/prompts/essay-correction.prompt.ts';
import { essayTranscriptionPrompts } from '../infrastructure/ai/prompts/essay-transcription.prompt.ts';
import { readSampleFolder } from '../infrastructure/essay-sample/sample-folder.ts';
import { aiCostUsd } from '../workers/essay-correction/essay-correction.worker.ts';
import { aiConnectionFromEnv, aiPricesFromEnv, correctionRules } from './ai.ts';
import { intEnv, requireEnv, requirePositiveInt } from './env.ts';

// Corrige uma amostra autorizada e compara com as notas de um corretor, antes de liberar uma versão do
// prompt (§10.7 do guia). Não usa o banco. A saída só tem códigos e notas: nada do que o aluno escreveu.
const USAGE = `Uso:
  npm run essays:compare -- check <pasta>   confere a amostra, sem chamar a IA
  npm run essays:compare -- run <pasta>     corrige e compara; cada redação custa até duas chamadas à IA, sem contar novas tentativas
A pasta, com amostra.json, fica fora do repositório. AI_PROMPT_VERSION escolhe a versão comparada.`;
const RETRY_DELAYS_MS = [5_000, 20_000];

const number = (value: number) => value.toFixed(1).replace('.', ',');
const signed = (value: number) => (value > 0 ? '+' : '') + number(value);

function table(rows: string[][]): string {
  const widths = rows[0]?.map((_, column) => Math.max(...rows.map((row) => row[column]?.length ?? 0))) ?? [];
  return rows.map((row) => row.map((cell, i) => (i === 0 ? cell.padEnd(widths[i] ?? 0) : cell.padStart(widths[i] ?? 0))).join('  ')).join('\n');
}

function describe({ criteria, total, essays }: GradingComparison): string {
  const averages = [...criteria, { id: 'Total', ...total }].map((row) => [
    row.id,
    number(row.graderMean),
    number(row.aiMean),
    number(row.meanDifference),
    signed(row.bias),
  ]);
  return [
    table([['Média', 'Corretor', 'IA', 'Diferença média', 'Tendência da IA'], ...averages]),
    table([['Redação', 'Corretor', 'IA', 'Diferença'], ...essays.map((e) => [e.id, String(e.grader), String(e.ai), signed(e.ai - e.grader)])]),
  ].join('\n\n');
}

const VERDICTS = { met: 'atendido', 'not-met': 'não atendido', inconclusive: 'inconclusivo, porque há redações sem comparação' };

async function main() {
  const [action, folder, ...rest] = process.argv.slice(2);
  if ((action !== 'check' && action !== 'run') || !folder || rest.length > 0) throw new Error(USAGE);

  const promptVersion = requireEnv('AI_PROMPT_VERSION');
  const prompt = essayCorrectionPrompts[promptVersion];
  const rubric = prompt && rubricFor(prompt.exam);
  if (!rubric) throw new Error(`Versão de prompt sem registro ou sem rubrica: ${promptVersion}`);
  const rules = correctionRules(prompt);

  const essays = await readSampleFolder(folder, rubric, {
    maxPages: intEnv('ESSAY_MAX_PAGES', 4),
    maxImageBytes: intEnv('ESSAY_IMAGE_MAX_BYTES', 8 * 1024 * 1024),
    maxChars: rules.transcription.maxChars,
  });
  const photos = essays.filter((essay) => essay.source.kind === 'pages').length;
  const size = `${essays.length} redações (${photos} por foto, ${essays.length - photos} por texto)`;
  if (action === 'check') {
    console.log(`Amostra válida: ${size}. Nenhuma chamada à IA foi feita.`);
    return;
  }

  const { baseURL, apiKey, simulated } = aiConnectionFromEnv();
  const prices = aiPricesFromEnv();
  const timeoutMs = requirePositiveInt('AI_TIMEOUT_MS');
  const model = requireEnv('AI_MODEL');
  const models = new Set<string>();
  let costUsd = 0;
  let done = 0;
  const gradeSample = makeGradeSample({
    ai: openAiAdapter({ baseURL, apiKey, model, timeoutMs, prompts: essayCorrectionPrompts, transcriptionPrompts: essayTranscriptionPrompts }),
    rubric,
    ...rules,
    timeoutMs,
    retryDelaysMs: RETRY_DELAYS_MS,
    onOutput: (output: AiOutput) => {
      models.add(output.model);
      costUsd += aiCostUsd(output.usage, prices);
    },
    onEssay: (id) => console.error(`${++done}/${essays.length} ${id}`),
  });

  const { scored, leftOut } = await gradeSample(essays);
  const comparison = compareGradings(rubric, scored);
  const sections = [
    [
      `Correção ${promptVersion}, transcrição ${rules.transcription.promptVersion}, modelo ${[...models].join(', ') || model}`,
      `Amostra: ${size}. Comparadas: ${scored.length}. Custo: US$ ${costUsd.toFixed(4)}`,
    ].join('\n'),
    comparison && describe(comparison),
    leftOut.length > 0 && `Ficaram de fora:\n${leftOut.map(({ id, reason }) => `  ${id}: ${reason}`).join('\n')}`,
    `Critério (diferença média de até ${MAX_MEAN_TOTAL_DIFFERENCE} pontos no total): ${simulated ? 'sem valor, porque as notas da IA são simuladas' : VERDICTS[acceptance(comparison, leftOut.length)]}.`,
  ];
  console.log(sections.filter(Boolean).join('\n\n'));
}

try {
  await main();
} catch (err) {
  console.error(err instanceof Error ? err.message : 'erro desconhecido');
  process.exitCode = 1;
}
