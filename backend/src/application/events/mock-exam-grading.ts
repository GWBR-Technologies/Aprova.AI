import { isDeepStrictEqual } from 'node:util';

import { appliesTo } from '../../domain/content/paper-coverage.ts';
import { gradeMockExam } from '../../domain/mock-exam/grade-mock-exam.ts';
import type { Tx } from '../ports/unit-of-work.port.ts';
import { toExamPaper } from '../queries/get-exam-paper-list.handler.ts';

import type { MockExamCompleted, MockExamRegradeRequested } from '@contracts/events/mock-exam.event.ts';
import type { MockExamResult } from '@contracts/queries/get-mock-exam-result.query.ts';

const outcomeOf = ({ correct, total, byArea, annulled, wrong }: MockExamResult) => ({ correct, total, byArea, annulled, wrong });

/**
 * Corrige com o gabarito vigente e publica MockExamProcessed. Também refaz a correção de um simulado
 * já concluído quando o gabarito muda; nesse caso, só grava e avisa se o resultado for outro.
 */
export async function gradeCompletedMockExam(tx: Tx, event: MockExamCompleted | MockExamRegradeRequested, now: Date, newId: () => string): Promise<boolean> {
  const exam = await tx.mockExams.lock(event.payload.mockExamId);
  if (!exam) return false;
  const { paperId, foreignLanguage, answers, startedAt, finishedAt } = exam.payload;
  // Sem este bloqueio, um gabarito novo poderia ser publicado entre a leitura e a gravação, e este
  // simulado, ainda não concluído, ficaria fora da nova correção.
  const paper = await tx.examPapers.lockForGrading(paperId);
  if (!paper) throw new Error('Prova do simulado não encontrada');

  const selected = new Map(answers.map((a) => [a.questionId, a.selectedOption]));
  // Uma questão que saiu da prova só conta para quem a recebeu.
  const questions = (await tx.examPapers.gradableQuestions(paperId)).filter(
    (q) => appliesTo(q, foreignLanguage) && (q.published || selected.has(q.id)),
  );
  const result: MockExamResult = {
    paper: toExamPaper(paper),
    foreignLanguage,
    ...gradeMockExam({ exam: paper.exam, questions, selected }),
    durationSeconds: Math.round((Date.parse(finishedAt) - Date.parse(startedAt)) / 1000),
    recalculated: exam.result !== null,
  };
  if (exam.result && isDeepStrictEqual(outcomeOf(exam.result), outcomeOf(result))) return false;

  const aggregateVersion = await tx.mockExams.complete(exam.id, result, now);
  await tx.outbox.add({
    eventId: newId(),
    type: 'MockExamProcessed',
    version: 1,
    occurredAt: now.toISOString(),
    aggregateId: exam.id,
    aggregateVersion,
    correlationId: event.correlationId,
    causationId: event.eventId,
    payload: { mockExamId: exam.id, userId: exam.userId },
  });
  return true;
}
