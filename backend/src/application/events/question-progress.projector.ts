import { foldAnswers } from '../../domain/study/question-progress.ts';
import type { Tx, UnitOfWork } from '../ports/unit-of-work.port.ts';

import type { MockExamProcessed } from '@contracts/events/mock-exam.event.ts';
import type { QuestionAnswered } from '@contracts/events/question.event.ts';
import type { OptionId } from '@contracts/queries/get-exam-paper-questions.query.ts';

const BATCH = 100;

/**
 * Refaz o estado das questões do aluno a partir de todas as respostas dele, com o gabarito vigente. Um
 * evento repetido, atrasado ou fora de ordem chega ao mesmo resultado (§11.1 do guia).
 */
export async function refreshQuestionProgress(tx: Tx, userId: string, questionIds: string[] | null) {
  await tx.answerHistory.lock(userId);
  const byQuestion = new Map<string, { selectedOption: OptionId; answeredAt: Date }[]>();
  for (const { questionId, selectedOption, answeredAt } of await tx.answerHistory.answers(userId, questionIds)) {
    const answers = byQuestion.get(questionId) ?? [];
    answers.push({ selectedOption, answeredAt });
    byQuestion.set(questionId, answers);
  }
  const rows = (await tx.examPapers.lockAnswered([...byQuestion.keys()])).flatMap(({ id, correctOption, ...question }) => {
    const progress = foldAnswers(byQuestion.get(id) ?? [], correctOption);
    return progress ? [{ questionId: id, ...question, ...progress }] : [];
  });
  await tx.questionProgress.replace(userId, questionIds, rows);
}

export async function projectAnswers(tx: Tx, event: QuestionAnswered | MockExamProcessed) {
  const answered =
    event.type === 'QuestionAnswered' ? await tx.answerHistory.ofPracticeAnswer(event.payload.answerId) : await tx.answerHistory.ofMockExam(event.payload.mockExamId);
  if (answered && answered.questionIds.length > 0) await refreshQuestionProgress(tx, answered.userId, answered.questionIds);
}

/**
 * Depois de publicar uma versão da prova: atualiza a matéria e refaz o que foi calculado pelo gabarito
 * anterior. Uma transação por aluno, para não segurar bloqueios; se parar no meio, a repetição continua.
 */
export async function refreshPaperProgress(uow: UnitOfWork, paperId: string) {
  await uow.run((tx) => tx.questionProgress.syncSubjects(paperId));
  for (;;) {
    const outdated = await uow.run((tx) => tx.questionProgress.outdated(paperId, BATCH));
    for (const { userId, questionIds } of outdated) await uow.run((tx) => refreshQuestionProgress(tx, userId, questionIds));
    if (outdated.length < BATCH) return;
  }
}

/** Reconstrói a projeção de todos os alunos; devolve quantos. */
export async function rebuildQuestionProgress(uow: UnitOfWork): Promise<number> {
  let [after, count]: [string | null, number] = [null, 0];
  for (;;) {
    const users: string[] = await uow.run((tx) => tx.answerHistory.respondents(after, BATCH));
    for (const userId of users) await uow.run((tx) => refreshQuestionProgress(tx, userId, null));
    count += users.length;
    after = users.at(-1) ?? null;
    if (users.length < BATCH) return count;
  }
}
