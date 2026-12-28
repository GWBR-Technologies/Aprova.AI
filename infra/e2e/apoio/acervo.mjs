// Gera duas pastas de carga com conteúdo inventado e marcado como EXEMPLO: uma prova com quatro questões (uma com
// imagem) e um tema de redação. Uso: node acervo.mjs <destino>
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const destino = process.argv[2];
const text = (value) => [{ kind: 'text', text: `EXEMPLO: ${value}` }];
const sourceUrl = 'https://exemplo.invalid/prova';
// Um PNG de 1 x 1 pixel.
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const question = (number) => ({
  number,
  foreignLanguage: null,
  area: 'humanas',
  subject: null,
  topic: null,
  statement: number === 2 ? [...text(`enunciado ${number}`), { kind: 'image', file: 'figura.png', description: 'EXEMPLO: figura' }] : text(`enunciado ${number}`),
  options: ['A', 'B', 'C', 'D'].map((id) => ({ id, content: text(`alternativa ${id}`) })),
  explanation: null,
  sourceUrl,
  credit: 'EXEMPLO',
  licenseStatus: 'cleared',
  answerKey: { correctOption: 'B', officialStatus: 'final', sourceUrl },
});

function folder(name, content, files = {}) {
  const dir = path.join(destino, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'content.json'), JSON.stringify(content));
  for (const [file, bytes] of Object.entries(files)) writeFileSync(path.join(dir, file), bytes);
}

const comum = { contentVersion: 1, exam: 'enem', year: 2020, application: 'regular' };
folder(
  'prova',
  {
    ...comum,
    kind: 'exam-paper',
    stage: '1º dia',
    booklet: 'EXEMPLO',
    durationMinutes: 60,
    questionCount: 4,
    foreignLanguages: [],
    retrievedAt: '2026-12-28',
    questions: [1, 2, 3, 4].map(question),
  },
  { 'figura.png': png },
);
folder('tema', {
  ...comum,
  kind: 'essay-theme',
  position: 1,
  title: 'EXEMPLO: tema inventado para o teste',
  genre: 'dissertativo-argumentativo',
  instructions: text('instruções'),
  supportTexts: [],
  sourceUrl,
  credit: 'EXEMPLO',
  licenseStatus: 'cleared',
});
