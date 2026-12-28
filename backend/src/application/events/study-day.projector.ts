import type { StudyFact } from '../ports/study-day.port.ts';
import type { Tx, UnitOfWork } from '../ports/unit-of-work.port.ts';

const BATCH = 100;

async function refreshStudyDays(tx: Tx, userId: string, day: string | null) {
  await tx.studyActivity.lock(userId);
  await tx.studyDays.replace(userId, day, await tx.studyActivity.days(userId, day));
}

/**
 * Refaz, a partir do write store, o dia em que o fato aconteceu. Como nada é somado, um evento repetido,
 * atrasado ou fora de ordem chega ao mesmo resultado (§11.1 do guia).
 */
export async function projectStudyDay(tx: Tx, fact: StudyFact) {
  const found = await tx.studyActivity.find(fact);
  if (found) await refreshStudyDays(tx, found.userId, found.day);
}

/** Reconstrói a projeção de todos os alunos; devolve quantos. */
export async function rebuildStudyDays(uow: UnitOfWork): Promise<number> {
  let [after, count]: [string | null, number] = [null, 0];
  for (;;) {
    const users: string[] = await uow.run((tx) => tx.studyActivity.students(after, BATCH));
    for (const userId of users) await uow.run((tx) => refreshStudyDays(tx, userId, null));
    count += users.length;
    after = users.at(-1) ?? null;
    if (users.length < BATCH) return count;
  }
}
