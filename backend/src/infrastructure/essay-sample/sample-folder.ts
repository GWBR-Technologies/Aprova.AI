import { access, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';

import { z } from 'zod';

import type { SampleEssay } from '../../application/essay-sample/grade-sample.ts';
import type { EssayThemeRecord } from '../../application/ports/essay-theme.port.ts';
import { contentBlockers } from '../../domain/content/release.ts';
import type { Rubric } from '../../domain/essay/rubric.ts';
import { readContentFolder } from '../content/content-folder.ts';

// Uma pasta com amostra.json, as fotos ou os textos, e as notas do corretor. São redações de pessoas:
// a pasta nunca fica dentro de um repositório, e cada redação é citada por um código, sem o nome.

const SCORE_STEP = 20; // a média das notas de dois corretores cai de 20 em 20

type Limits = { maxPages: number; maxImageBytes: number; maxChars: number };

const manifestSchema = (rubric: Rubric, limits: Limits) => {
  const score = z.number().int().min(0).max(rubric.maxScore).multipleOf(SCORE_STEP);
  const file = z.string().min(1).max(200);
  const essay = z
    .strictObject({
      id: z.string().regex(/^[a-z0-9-]{1,40}$/, 'use um código em minúsculas, sem o nome de quem escreveu'),
      theme: z.string(),
      pages: z.array(file).min(1).max(limits.maxPages).optional(),
      text: file.optional(),
      scores: z.strictObject(Object.fromEntries(rubric.criteria.map(({ id }) => [id, score]))),
    })
    .refine((e) => (e.pages === undefined) !== (e.text === undefined), 'informe pages ou text, e só um dos dois');
  return z
    .strictObject({
      /** Quem autorizou o uso destas redações e o envio delas à IA. */
      authorization: z.string().trim().min(10).max(500),
      themes: z.record(z.string(), z.string().min(1)),
      essays: z.array(essay).min(1),
    })
    .refine((m) => new Set(m.essays.map((e) => e.id)).size === m.essays.length, { error: 'há redação com código repetido', path: ['essays'] });
};

async function assertOutsideRepository(folder: string) {
  for (let dir = folder; ; dir = path.dirname(dir)) {
    const found = await access(path.join(dir, '.git')).then(
      () => true,
      () => false,
    );
    if (found) throw new Error('a amostra não pode ficar dentro de um repositório Git');
    if (dir === path.dirname(dir)) return;
  }
}

/** Lê e valida a amostra inteira antes de qualquer chamada paga. */
export async function readSampleFolder(dir: string, rubric: Rubric, limits: Limits): Promise<SampleEssay[]> {
  const folder = await realpath(dir);
  await assertOutsideRepository(folder);
  const manifest = manifestSchema(rubric, limits).safeParse(JSON.parse(await readFile(path.join(folder, 'amostra.json'), 'utf8')));
  if (!manifest.success) throw new Error(z.prettifyError(manifest.error));
  const { themes, essays } = manifest.data;

  const loadedThemes = new Map<string, EssayThemeRecord>();
  for (const [name, themeDir] of Object.entries(themes)) loadedThemes.set(name, await readTheme(path.resolve(folder, themeDir), name, rubric));

  async function readInside(id: string, file: string, maxBytes: number): Promise<Buffer> {
    const target = await realpath(path.join(folder, file)).catch(() => null);
    if (!target?.startsWith(folder + path.sep)) throw new Error(`${id}: arquivo não encontrado dentro da pasta`);
    if ((await stat(target)).size > maxBytes) throw new Error(`${id}: arquivo acima de ${maxBytes} bytes`);
    return readFile(target);
  }

  async function readPages(id: string, pages: string[]): Promise<Uint8Array[]> {
    const images: Uint8Array[] = [];
    for (const page of pages) images.push(await readInside(id, page, limits.maxImageBytes));
    if (!images.every((image) => image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff)) throw new Error(`${id}: as fotos precisam ser JPEG`);
    return images;
  }

  async function readText(id: string, file: string): Promise<string> {
    const text = (await readInside(id, file, limits.maxChars * 4)).toString('utf8').replaceAll('\r\n', '\n');
    if (!text.trim() || text.length > limits.maxChars) throw new Error(`${id}: texto vazio ou acima de ${limits.maxChars} caracteres`);
    return text;
  }

  const sample: SampleEssay[] = [];
  for (const { id, theme: themeName, pages = [], text, scores } of essays) {
    const theme = loadedThemes.get(themeName);
    if (!theme) throw new Error(`${id}: o tema "${themeName}" não está em themes`);
    if (text !== undefined) {
      sample.push({ id, theme, source: { kind: 'text', text: await readText(id, text) }, grader: scores });
      continue;
    }
    // As fotos são conferidas agora e lidas de novo na vez de cada redação, para não ficarem todas na memória.
    await readPages(id, pages);
    sample.push({ id, theme, source: { kind: 'pages', read: () => readPages(id, pages) }, grader: scores });
  }
  return sample;
}

/** O tema como a IA o receberia em produção: só com os textos de apoio liberados. */
async function readTheme(dir: string, name: string, rubric: Rubric): Promise<EssayThemeRecord> {
  const { draft } = await readContentFolder(dir);
  if (draft.kind !== 'essay-theme' || draft.exam !== rubric.id) throw new Error(`tema "${name}": a pasta não é um tema de redação do ${rubric.id}`);
  const { exam, year, application, position, title, genre, instructions, sourceUrl, credit } = draft;
  const released = draft.supportTexts.filter((support) => contentBlockers(support).length === 0);
  return {
    ...{ id: draft.slug, version: draft.contentVersion, exam, year, application, position, title, genre, instructions, sourceUrl, credit },
    supportTexts: released.flatMap((support) => support.content),
    supportTextsOmitted: released.length < draft.supportTexts.length,
    status: 'published',
    aggregateVersion: 1,
  };
}
