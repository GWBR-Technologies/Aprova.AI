import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Pastas de carga com conteúdo inventado e marcado como EXEMPLO.

const text = (value: string) => [{ kind: 'text', text: `EXEMPLO: ${value}` }];
const sourceUrl = 'https://exemplo.invalid/prova';

export const questionFile = (number: number, over: Record<string, unknown> = {}) => ({
  number,
  foreignLanguage: null,
  area: 'humanas',
  subject: null,
  topic: null,
  statement: text(`enunciado ${number}`),
  options: ['A', 'B', 'C'].map((id) => ({ id, content: text(`alternativa ${id}`) })),
  explanation: null,
  sourceUrl,
  credit: 'EXEMPLO',
  licenseStatus: 'cleared',
  answerKey: { correctOption: 'B', officialStatus: 'final', sourceUrl },
  ...over,
});

export const paperFile = (questions: unknown[], over: Record<string, unknown> = {}) => ({
  kind: 'exam-paper',
  contentVersion: 1,
  exam: 'enem',
  year: 2020,
  application: 'regular',
  stage: '1º dia',
  booklet: 'EXEMPLO',
  durationMinutes: 60,
  questionCount: questions.length,
  foreignLanguages: [],
  retrievedAt: '2026-12-27',
  questions,
  ...over,
});

export const themeFile = (over: Record<string, unknown> = {}) => ({
  kind: 'essay-theme',
  contentVersion: 1,
  exam: 'enem',
  year: 2020,
  application: 'regular',
  position: 1,
  title: 'EXEMPLO: tema inventado',
  genre: 'dissertativo-argumentativo',
  instructions: text('instruções'),
  supportTexts: [],
  sourceUrl,
  credit: 'EXEMPLO',
  licenseStatus: 'cleared',
  ...over,
});

/** Menor começo de arquivo que a carga reconhece como PNG. */
export const PNG = Buffer.from('89504e470d0a1a0a00', 'hex');

export async function contentFolder(content: unknown, files: Record<string, Buffer> = {}): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'acervo-'));
  await writeFile(path.join(dir, 'content.json'), JSON.stringify(content));
  for (const [name, bytes] of Object.entries(files)) await writeFile(path.join(dir, name), bytes);
  return dir;
}
