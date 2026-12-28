import { createHash } from 'node:crypto';
import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';

import { z } from 'zod';

import type { ContentDraft, LoadedContent } from '../../application/ports/content-admin.port.ts';
import { contentImageType, MAX_CONTENT_IMAGE_BYTES } from '../../domain/content/image.ts';
import { canonicalJson, sha256 } from '../persistence/canonical-json.ts';

import type { ContentBlock } from '@contracts/queries/get-exam-paper-questions.query.ts';

// Uma pasta por prova ou tema: content.json e as imagens citadas nele. As pastas ficam fora do
// repositório, que é público. Chaves desconhecidas são recusadas, para que um erro de digitação
// num campo opcional não passe despercebido.

const text = (max: number) => z.string().trim().min(1).max(max);
const url = z.url({ protocol: /^https$/ });
const license = z.enum(['pending', 'cleared', 'denied']);
const optionId = z.enum(['A', 'B', 'C', 'D', 'E']);
const language = z.enum(['en', 'es']);

const header = {
  contentVersion: z.number().int().positive(),
  exam: z.enum(['enem', 'fuvest', 'unicamp', 'outros']),
  year: z.number().int().min(1990).max(2100),
  application: text(60),
};

const isUnique = (values: unknown[]) => new Set(values).size === values.length;

async function readImage(folder: string, file: string): Promise<{ assetId: string; bytes: Uint8Array }> {
  const target = await realpath(path.join(folder, file)).catch(() => {
    throw new Error('imagem não encontrada');
  });
  if (!target.startsWith(folder + path.sep)) throw new Error('a imagem precisa estar dentro da pasta');
  const { size } = await stat(target);
  if (size > MAX_CONTENT_IMAGE_BYTES) throw new Error(`a imagem tem ${size} bytes, e o limite é ${MAX_CONTENT_IMAGE_BYTES}`);
  const bytes = await readFile(target);
  if (!contentImageType(bytes)) throw new Error('a imagem precisa ser PNG ou JPEG');
  return { assetId: createHash('sha256').update(bytes).digest('hex'), bytes };
}

/** `images` recebe as imagens lidas, uma vez cada uma. */
function contentSchema(folder: string, images: Map<string, Uint8Array>) {
  const image = z
    .strictObject({ kind: z.literal('image'), file: text(200), description: text(4_000) })
    .transform(async ({ file, description }, ctx) => {
      try {
        const { assetId, bytes } = await readImage(folder, file);
        images.set(assetId, bytes);
        return { kind: 'image' as const, assetId, description };
      } catch (err) {
        ctx.addIssue({ code: 'custom', message: err instanceof Error ? err.message : 'imagem ilegível', path: ['file'] });
        return z.NEVER;
      }
    });
  const blocks = z
    .array(z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('text'), text: text(20_000) }), image]) satisfies z.ZodType<ContentBlock>)
    .min(1);

  const question = z
    .strictObject({
      number: z.number().int().min(1).max(999),
      foreignLanguage: language.nullable(),
      area: z.enum(['linguagens', 'matematica', 'natureza', 'humanas']),
      subject: text(100).nullable(),
      topic: text(100).nullable(),
      statement: blocks,
      options: z.array(z.strictObject({ id: optionId, content: blocks })).min(2).max(5),
      explanation: z.strictObject({ author: text(120), reviewer: text(120), content: blocks }).nullable(),
      sourceUrl: url,
      credit: text(500),
      licenseStatus: license,
      answerKey: z
        .strictObject({ correctOption: optionId.nullable(), officialStatus: z.enum(['preliminary', 'final']), sourceUrl: url })
        .nullable(),
    })
    .refine((q) => q.options.every((o, i) => o.id === optionId.options[i]), { error: 'as alternativas precisam seguir a ordem A, B, C...', path: ['options'] })
    .refine((q) => !q.answerKey?.correctOption || q.options.some((o) => o.id === q.answerKey?.correctOption), {
      error: 'o gabarito aponta para uma alternativa que não existe',
      path: ['answerKey', 'correctOption'],
    })
    .refine((q) => q.topic === null || q.subject !== null, { error: 'o tema precisa da matéria', path: ['subject'] });

  const paper = z
    .strictObject({
      kind: z.literal('exam-paper'),
      ...header,
      stage: text(60),
      booklet: text(60),
      durationMinutes: z.number().int().min(1).max(1_440),
      questionCount: z.number().int().min(1).max(999),
      foreignLanguages: z.array(language).refine(isUnique, { error: 'língua repetida' }),
      retrievedAt: z.iso.date(),
      questions: z.array(question).min(1),
    })
    .refine((p) => isUnique(p.questions.map((q) => `${q.number}/${q.foreignLanguage}`)), { error: 'questão repetida', path: ['questions'] })
    .refine((p) => p.questions.every((q) => q.foreignLanguage === null || p.foreignLanguages.includes(q.foreignLanguage)), {
      error: 'há questão de uma língua que não está em foreignLanguages',
      path: ['foreignLanguages'],
    })
    .refine((p) => new Set(p.questions.map((q) => q.number)).size <= p.questionCount, { error: 'há mais questões do que questionCount', path: ['questions'] })
    .transform((p) => ({ ...p, slug: slugOf('prova', p, p.stage) }));

  const theme = z
    .strictObject({
      kind: z.literal('essay-theme'),
      ...header,
      position: z.number().int().min(1).max(20),
      title: text(300),
      genre: text(100),
      instructions: blocks,
      supportTexts: z.array(z.strictObject({ licenseStatus: license, content: blocks })),
      sourceUrl: url,
      credit: text(500),
      licenseStatus: license,
    })
    .transform((t) => ({ ...t, slug: slugOf('tema', t, String(t.position)) }));

  return z.discriminatedUnion('kind', [paper, theme]) satisfies z.ZodType<ContentDraft>;
}

/** Vem da identidade da prova ou do tema, e não do arquivo: duas pastas da mesma prova são o mesmo rascunho. */
const slugOf = (prefix: string, c: { exam: string; year: number; application: string }, last: string) =>
  [prefix, c.exam, c.year, c.application, last]
    .join('-')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');

/** Lê e valida a pasta sem gravar nada. Lança com todos os problemas encontrados. */
export async function readContentFolder(dir: string): Promise<LoadedContent> {
  const folder = await realpath(dir);
  const json: unknown = JSON.parse(await readFile(path.join(folder, 'content.json'), 'utf8'));
  const images = new Map<string, Uint8Array>();
  const parsed = await contentSchema(folder, images).safeParseAsync(json);
  if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
  return { draft: parsed.data, hash: sha256(canonicalJson(parsed.data)).toString('hex'), images };
}
