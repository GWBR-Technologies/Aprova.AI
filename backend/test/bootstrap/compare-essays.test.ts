import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startFakeAi } from '../fake-ai/server.ts';
import { contentFolder, themeFile } from '../support/content-folder.ts';
import { EXAMPLE_LINES } from '../support/essay-ai.ts';

// O comando como um processo de verdade, contra a IA simulada. As redações e as notas são inventadas.
const script = fileURLToPath(new URL('../../src/bootstrap/compare-essays.ts', import.meta.url));
let fake: Awaited<ReturnType<typeof startFakeAi>>;
beforeAll(async () => {
  fake = await startFakeAi();
});
beforeEach(() => fake.setScenario({}));
afterAll(() => fake.close());

function run(args: string[], env: NodeJS.ProcessEnv = {}) {
  const base = {
    NODE_ENV: 'test',
    AI_FAKE_URL: fake.baseURL,
    AI_PROMPT_VERSION: 'enem-v1',
    AI_MODEL: 'ia-simulada',
    AI_TIMEOUT_MS: '2000',
    AI_PRICE_INPUT_PER_M: '1',
    AI_PRICE_CACHED_INPUT_PER_M: '0.05',
    AI_PRICE_OUTPUT_PER_M: '5',
  };
  return new Promise<{ code: number; output: string }>((resolve) => {
    execFile(process.execPath, [script, ...args], { env: { ...base, ...env } }, (error, stdout, stderr) => {
      resolve({ code: error ? Number(error.code) : 0, output: stdout + stderr });
    });
  });
}

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
const scores = (value: number) => ({ C1: value, C2: value, C3: value, C4: value, C5: value });
const photo = (id: string, over: object = {}) => ({ id, theme: 'exemplo', pages: ['folha.jpg'], scores: scores(120), ...over });

async function sample(essays: object[], over: object = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), 'amostra-'));
  const theme = await contentFolder(
    themeFile({ supportTexts: [{ licenseStatus: 'pending', content: [{ kind: 'text', text: 'EXEMPLO sem liberação' }] }] }),
  );
  const manifest = { authorization: 'EXEMPLO: redações inventadas para teste', themes: { exemplo: theme }, essays, ...over };
  await writeFile(path.join(dir, 'amostra.json'), JSON.stringify(manifest));
  await writeFile(path.join(dir, 'folha.jpg'), JPEG);
  await writeFile(path.join(dir, 'texto.txt'), EXAMPLE_LINES.join('\r\n'));
  return dir;
}

describe('essays:compare', () => {
  it('confere a amostra sem chamar a IA', async () => {
    const dir = await sample([photo('r01'), { id: 'r02', theme: 'exemplo', text: 'texto.txt', scores: scores(80) }]);
    const { code, output } = await run(['check', dir]);
    expect({ code, output }).toEqual({ code: 0, output: 'Amostra válida: 2 redações (1 por foto, 1 por texto). Nenhuma chamada à IA foi feita.\n' });
    expect(fake.calls).toEqual({ transcription: 0, correction: 0 });
  });

  it('corrige, compara e avisa que a nota simulada não vale, sem mostrar as redações', async () => {
    // A IA simulada dá sempre 160, 120, 120, 160 e 80: total 640.
    const dir = await sample([photo('r01'), { id: 'r02', theme: 'exemplo', text: 'texto.txt', scores: scores(160) }]);
    const { code, output } = await run(['run', dir]);
    expect(code).toBe(0);
    expect(fake.calls).toEqual({ transcription: 1, correction: 2 });
    expect(output).toContain('modelo ia-simulada');
    expect(output).toMatch(/^C1 +140,0 +160,0 +20,0 +\+20,0$/m);
    expect(output).toMatch(/^Total +700,0 +640,0 +100,0 +-60,0$/m);
    expect(output).toMatch(/^r01 +600 +640 +\+40,0$/m);
    expect(output).toContain('sem valor, porque as notas da IA são simuladas');
    expect(output).not.toMatch(/educassão|Página 1|inventado/);
  });

  it('lista a redação que ficou de fora', async () => {
    fake.setScenario({ transcription: { outcome: 'unreadable' } });
    const { output } = await run(['run', await sample([photo('r01')])]);
    expect(output).toContain('r01: folha ilegível');
    expect(output).toContain('Comparadas: 0');
  });

  it.each([
    ['nota fora da escala', [photo('r01', { scores: scores(130) })], 'multiple of 20'],
    ['competência ausente', [photo('r01', { scores: { C1: 120 } })], 'C2'],
    ['nome no lugar do código', [photo('Maria Silva')], 'sem o nome'],
    ['código repetido', [photo('r01'), photo('r01')], 'código repetido'],
    ['foto e texto juntos', [photo('r01', { text: 'texto.txt' })], 'só um dos dois'],
    ['tema desconhecido', [photo('r01', { theme: 'outro' })], 'não está em themes'],
    ['arquivo que não é JPEG', [photo('r01', { pages: ['texto.txt'] })], 'JPEG'],
    ['arquivo fora da pasta', [photo('r01', { pages: ['../fora.jpg'] })], 'dentro da pasta'],
  ])('recusa antes de chamar a IA: %s', async (_, essays, reason) => {
    const { code, output } = await run(['run', await sample(essays)]);
    expect(code).toBe(1);
    expect(output).toContain(reason);
    expect(fake.calls).toEqual({ transcription: 0, correction: 0 });
  });

  it('exige dizer quem autorizou o uso das redações', async () => {
    const { code, output } = await run(['check', await sample([photo('r01')], { authorization: undefined })]);
    expect(code).toBe(1);
    expect(output).toContain('authorization');
  });

  it('recusa uma pasta dentro de um repositório', async () => {
    const dir = await sample([photo('r01')]);
    await mkdir(path.join(dir, '.git'));
    const { code, output } = await run(['check', dir]);
    expect(code).toBe(1);
    expect(output).toContain('repositório Git');
  });

  it('segue a trava da IA simulada e recusa versão de prompt desconhecida', async () => {
    const dir = await sample([photo('r01')]);
    expect((await run(['run', dir], { NODE_ENV: 'production' })).output).toContain('AI_FAKE_URL recusada');
    expect((await run(['run', dir], { AI_PROMPT_VERSION: 'nada' })).output).toContain('Versão de prompt sem registro');
    expect((await run([])).output).toContain('Uso:');
  });
});
