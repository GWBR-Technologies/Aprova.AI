// O que o aluno já respondeu e a fila de revisão de erros: a cópia do servidor mais o que este
// aparelho respondeu depois (spec de desempenho e revisão, §2.2 e §3.4).
import type { OptionId } from '@contracts/queries/get-exam-paper-questions.query';
import type { QuestionProgress, QuestionProgressView } from '@contracts/queries/get-question-progress.query';

import { apiGet } from '@/core/api/http';
import { readViewCopy, saveViewCopy } from '@/core/storage/view-copy';

const SERVER_COPY = 'question-progress';
const LOCAL_ANSWERS = 'local-answers';
const PAGE_SIZE = 500;
// America/Sao_Paulo é UTC-3 o ano todo desde o fim do horário de verão (2019).
const SAO_PAULO_OFFSET_MS = -3 * 60 * 60_000;

export const progressKey = (userId: string) => ['question-progress', userId] as const;

export type LocalAnswer = { selectedOption: OptionId; answeredAt: string };
type LocalAnswers = Record<string, LocalAnswer>;

/** `unsynced`: respondida neste aparelho depois do que o servidor sabe. */
export type ProgressEntry = QuestionProgress & { unsynced: boolean };

/** Por questão, vale a resposta mais nova. */
export function mergeProgress(server: QuestionProgress[], local: LocalAnswers): ProgressEntry[] {
  const entries = new Map<string, ProgressEntry>(server.map((item) => [item.questionId, { ...item, unsynced: false }]));
  for (const [questionId, answer] of Object.entries(local)) {
    const known = entries.get(questionId);
    if (known && Date.parse(known.answeredAt) >= Date.parse(answer.answeredAt)) continue;
    entries.set(questionId, { ...answer, questionId, review: known?.review ?? null, unsynced: true });
  }
  return [...entries.values()];
}

export type ReviewQueue = {
  /** Vencidas até hoje, da mais atrasada para a mais recente. */
  due: ProgressEntry[];
  /** Ainda na fila, para outro dia. */
  later: number;
  /** Saíram da fila com três acertos seguidos. */
  mastered: number;
};

/** O que foi respondido depois do que o servidor sabe sai da fila do dia até ele alcançar. */
export function reviewQueue(entries: ProgressEntry[], now: number): ReviewQueue {
  const today = new Date(now + SAO_PAULO_OFFSET_MS).toISOString().slice(0, 10);
  const queue: ReviewQueue = { due: [], later: 0, mastered: 0 };
  for (const entry of entries) {
    if (!entry.review || entry.unsynced) continue;
    if (entry.review.dueOn === null) queue.mastered += 1;
    else if (entry.review.dueOn > today) queue.later += 1;
    else queue.due.push(entry);
  }
  queue.due.sort((a, b) => (a.review?.dueOn ?? '').localeCompare(b.review?.dueOn ?? ''));
  return queue;
}

const readLocal = async (userId: string) => (await readViewCopy<LocalAnswers>(userId, LOCAL_ANSWERS)) ?? {};

// Uma mudança de cada vez: duas respostas seguidas não apagam uma à outra.
let writing: Promise<unknown> = Promise.resolve();

function changeLocal(userId: string, change: (answers: LocalAnswers) => LocalAnswers): Promise<void> {
  const next = writing.then(async () => saveViewCopy(userId, LOCAL_ANSWERS, change(await readLocal(userId))));
  writing = next.catch(() => undefined);
  return next;
}

export function recordLocalAnswer(userId: string, questionId: string, answer: LocalAnswer): Promise<void> {
  return changeLocal(userId, (answers) => ({ ...answers, [questionId]: answer }));
}

/** Baixa o progresso inteiro, guarda a cópia e esquece as respostas locais que ele já cobre. */
export async function refreshProgress(userId: string): Promise<void> {
  const items: QuestionProgress[] = [];
  let after: string | null = null;
  do {
    const path: string = `/v1/me/question-progress?limit=${PAGE_SIZE}${after ? `&after=${encodeURIComponent(after)}` : ''}`;
    const view: QuestionProgressView = await apiGet<QuestionProgressView>(path);
    items.push(...view.items);
    after = view.nextAfter;
  } while (after !== null);
  saveViewCopy(userId, SERVER_COPY, items);

  const known = new Map(items.map((item) => [item.questionId, Date.parse(item.answeredAt)]));
  await changeLocal(userId, (answers) =>
    Object.fromEntries(
      Object.entries(answers).filter(([id, answer]) => (known.get(id) ?? -Infinity) < Date.parse(answer.answeredAt)),
    ),
  );
}

/** Só o que está no aparelho: não espera a rede. */
export async function readProgress(userId: string): Promise<ProgressEntry[]> {
  const [server, local] = await Promise.all([
    readViewCopy<QuestionProgress[]>(userId, SERVER_COPY),
    readLocal(userId),
  ]);
  return mergeProgress(server ?? [], local);
}
