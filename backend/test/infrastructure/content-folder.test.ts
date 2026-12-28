import { describe, expect, it } from 'vitest';

import { readContentFolder } from '../../src/infrastructure/content/content-folder.ts';
import { contentFolder, paperFile, PNG, questionFile, themeFile } from '../support/content-folder.ts';

const image = (file: string) => ({ statement: [{ kind: 'image', file, description: 'EXEMPLO: figura' }] });
const read = async (content: unknown, files?: Record<string, Buffer>) => readContentFolder(await contentFolder(content, files));

describe('leitura da pasta de carga', () => {
  it('identifica a prova pelos dados dela e troca o arquivo da imagem pelo SHA-256', async () => {
    const { draft } = await read(paperFile([questionFile(1, image('figura.png'))]), { 'figura.png': PNG });
    expect(draft.slug).toBe('prova-enem-2020-regular-1o-dia');
    if (draft.kind !== 'exam-paper') throw new Error('tipo inesperado');
    expect(draft.questions[0]?.statement).toEqual([{ kind: 'image', assetId: expect.stringMatching(/^[0-9a-f]{64}$/), description: 'EXEMPLO: figura' }]);
    expect((await read(themeFile())).draft.slug).toBe('tema-enem-2020-regular-1');
  });

  it('o hash muda quando muda o texto ou só os bytes de uma imagem', async () => {
    const content = paperFile([questionFile(1, image('f.png'))]);
    const hash = async (bytes: Buffer, c: unknown = content) => (await read(c, { 'f.png': bytes })).hash;
    const original = await hash(PNG);
    expect(await hash(PNG)).toBe(original);
    expect(await hash(Buffer.concat([PNG, PNG]))).not.toBe(original);
    expect(await hash(PNG, { ...content, credit: undefined, durationMinutes: 61 })).not.toBe(original);
  });

  it('aceita uma imagem do tamanho do limite e devolve os bytes dela', async () => {
    const bytes = Buffer.concat([PNG, Buffer.alloc(1_000_000 - PNG.length)]);
    const { images } = await read(paperFile([questionFile(1, image('f.png')), questionFile(2, image('f.png'))]), { 'f.png': bytes });
    expect([...images.values()].map((b) => bytes.equals(b))).toEqual([true]);
  });

  it.each([
    ['imagem fora da pasta', [questionFile(1, image('../../../../etc/hostname'))], 'dentro da pasta'],
    ['imagem ausente', [questionFile(1, image('nada.png'))], 'não encontrada'],
    ['arquivo que não é imagem', [questionFile(1, image('content.json'))], 'PNG ou JPEG'],
    ['imagem acima do limite', [questionFile(1, image('grande.png'))], 'o limite é 1000000'],
    ['gabarito em alternativa inexistente', [questionFile(1, { answerKey: { correctOption: 'E', officialStatus: 'final', sourceUrl: 'https://exemplo.invalid' } })], 'não existe'],
    ['alternativas fora de ordem', [questionFile(1, { options: ['B', 'A'].map((id) => ({ id, content: [{ kind: 'text', text: 'x' }] })) })], 'ordem A, B, C'],
    ['questão repetida', [questionFile(1), questionFile(1)], 'repetida'],
    ['língua não declarada', [questionFile(1, { foreignLanguage: 'en' })], 'foreignLanguages'],
    ['campo desconhecido', [questionFile(1, { licenca: 'ok' })], 'licenca'],
  ])('recusa %s', async (_, questions, message) => {
    const files = { 'grande.png': Buffer.concat([PNG, Buffer.alloc(1_000_000 - PNG.length + 1)]) };
    await expect(read(paperFile(questions), files)).rejects.toThrow(message);
  });
});
