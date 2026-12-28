import { Directory, File, Paths } from 'expo-file-system';

import type { ExamPaper, ForeignLanguage, OptionId, Question } from '@contracts/queries/get-exam-paper-questions.query';

/** O que não muda durante o simulado: a prova como foi baixada, já na língua escolhida. */
export type MockAttemptSheet = {
  mockExamId: string;
  paper: ExamPaper;
  questions: Question[];
  foreignLanguage: ForeignLanguage | null;
  startedAt: string;
};

export type MockAttemptProgress = {
  /** Sem a chave, a questão está em branco. */
  answers: Record<string, OptionId>;
  index: number;
};

export type MockAttempt = MockAttemptSheet & MockAttemptProgress;

const folderOf = (userId: string) => new Directory(Paths.document, 'mock-exam', userId);
const sheetFile = (userId: string) => new File(folderOf(userId), 'prova.json');
const progressFile = (userId: string) => new File(folderOf(userId), 'respostas.json');

function write(file: File, value: unknown) {
  file.create({ overwrite: true });
  file.write(JSON.stringify(value));
}

/** A prova é gravada uma vez; as respostas, a cada toque, num arquivo pequeno. */
export function startAttempt(userId: string, sheet: MockAttemptSheet): void {
  folderOf(userId).create({ intermediates: true, idempotent: true });
  write(progressFile(userId), { answers: {}, index: 0 } satisfies MockAttemptProgress);
  write(sheetFile(userId), sheet);
}

export function saveProgress(userId: string, progress: MockAttemptProgress): void {
  write(progressFile(userId), progress);
}

export function clearAttempt(userId: string): void {
  try {
    const folder = folderOf(userId);
    if (folder.exists) folder.delete();
  } catch {
    // A próxima prova iniciada sobrescreve os arquivos.
  }
}

/** O simulado em andamento neste aparelho. Um arquivo ilegível é descartado. */
export async function loadAttempt(userId: string): Promise<MockAttempt | null> {
  const sheet = sheetFile(userId);
  if (!sheet.exists) return null;
  try {
    const [saved, progress] = await Promise.all([sheet.text(), progressFile(userId).text()]);
    return { ...(JSON.parse(saved) as MockAttemptSheet), ...(JSON.parse(progress) as MockAttemptProgress) };
  } catch {
    clearAttempt(userId);
    return null;
  }
}
