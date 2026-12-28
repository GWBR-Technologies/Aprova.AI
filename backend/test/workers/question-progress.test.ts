import { randomUUID } from 'node:crypto';

import pino from 'pino';
import { beforeEach, describe, expect, it } from 'vitest';

import { makeAnswerQuestionHandler } from '../../src/application/commands/answer-question.handler.ts';
import { makeCompleteMockExamHandler } from '../../src/application/commands/complete-mock-exam.handler.ts';
import { rebuildQuestionProgress } from '../../src/application/events/question-progress.projector.ts';
import { makeGetQuestionProgressHandler } from '../../src/application/queries/get-question-progress.handler.ts';
import { makeMockExamProcessor } from '../../src/workers/mock-exam-processing/mock-exam-processing.worker.ts';
import { makeProjectionsProcessor } from '../../src/workers/projections/projections.worker.ts';
import { examplePaper, exampleQuestion, seedPaper } from '../support/content-memory-store.ts';
import { answerTo, mockExamOf } from '../support/exam-commands.ts';
import { memoryStore } from '../support/memory-store.ts';

import type { OptionId } from '@contracts/queries/get-exam-paper-questions.query.ts';
import type { QuestionProgressRequest } from '@contracts/queries/get-question-progress.query.ts';

const logger = pino({ level: 'silent' });
const now = () => new Date('2026-10-31T12:00:00Z');
let store: ReturnType<typeof memoryStore>;
const paper = examplePaper({ questionCount: 2 });
const [first, second] = [exampleQuestion(paper.id, 1), exampleQuestion(paper.id, 2)]; // a certa é a B

beforeEach(() => {
  store = memoryStore(now);
  seedPaper(store.state.content, { ...paper }, [{ ...first }, { ...second }]);
});

const deps = () => ({ uow: store.uow, now, newId: randomUUID });
const answer = (questionId: string, selectedOption: OptionId, issuedAt: string, userId = 'user-1') =>
  makeAnswerQuestionHandler(deps())(userId, { commandId: randomUUID(), issuedAt, payload: answerTo(questionId, { selectedOption }) });
const complete = (payload: Parameters<typeof mockExamOf>[1]) =>
  makeCompleteMockExamHandler(deps())('user-1', { commandId: randomUUID(), issuedAt: now().toISOString(), payload: mockExamOf(paper.id, payload) });
const read = (request: QuestionProgressRequest = {}, userId = 'user-1') =>
  makeGetQuestionProgressHandler({ reads: store.questionProgressReads, now })(userId, request);

/** Entrega aos Workers tudo o que está no outbox, de trás para a frente se `reversed`. */
async function deliver({ reversed = false } = {}) {
  const grade = makeMockExamProcessor({ ...deps(), logger });
  for (const { message } of [...store.state.outbox]) if (message.type === 'MockExamCompleted') await grade({ jobId: 'j', message, attemptsMade: 0, maxAttempts: 5 });
  const project = makeProjectionsProcessor({ uow: store.uow, logger });
  const pending = [...store.state.outbox];
  for (const { message } of reversed ? pending.reverse() : pending) await project({ jobId: 'j', message, attemptsMade: 0, maxAttempts: 5 });
}

describe('progresso das questões', () => {
  it('chega ao mesmo estado com eventos repetidos e fora de ordem', async () => {
    await answer(first.id, 'A', '2026-10-28T12:00:00Z');
    await answer(first.id, 'B', '2026-10-29T12:00:00Z');
    await answer(second.id, 'B', '2026-10-29T12:00:00Z');
    await deliver({ reversed: true });
    await deliver();

    const { items } = await read();
    expect(items).toHaveLength(2);
    expect(items).toContainEqual({
      questionId: first.id,
      selectedOption: 'B',
      answeredAt: '2026-10-29T12:00:00.000Z',
      review: { dueOn: '2026-11-01', streak: 1, timesWrong: 1, lastWrongAt: '2026-10-28T12:00:00.000Z' },
    });
    expect(items).toContainEqual({ questionId: second.id, selectedOption: 'B', answeredAt: '2026-10-29T12:00:00.000Z', review: null });
  });

  it('conta o que foi respondido no simulado, menos as questões em branco', async () => {
    await answer(first.id, 'B', '2026-10-31T10:00:00Z');
    await complete({ answers: [{ questionId: first.id, selectedOption: 'A' }, { questionId: second.id, selectedOption: null }] });
    await deliver();
    expect((await read()).items).toMatchObject([
      { questionId: first.id, selectedOption: 'A', answeredAt: '2026-10-31T11:40:00.000Z', review: { streak: 0, timesWrong: 1, dueOn: '2026-11-01' } },
    ]);
  });

  it('com o relógio do aparelho adiantado, vale a hora do recebimento', async () => {
    await answer(first.id, 'A', '2030-01-01T00:00:00Z');
    await complete({ finishedAt: '2030-01-01T00:00:00Z', answers: [{ questionId: second.id, selectedOption: 'A' }] });
    await deliver();
    for (const item of (await read()).items) expect(item).toMatchObject({ answeredAt: now().toISOString(), review: { dueOn: '2026-11-01' } });
  });

  it('gabarito novo e questão anulada refazem o que já foi respondido', async () => {
    await answer(first.id, 'A', '2026-10-30T12:00:00Z');
    await deliver();
    const publish = async (change: object, aggregateVersion: number) => {
      Object.assign(store.state.content.questions.get(first.id) ?? {}, change);
      Object.assign(store.state.content.examPapers.get(paper.id) ?? {}, { aggregateVersion });
      await makeProjectionsProcessor({ uow: store.uow, logger })({
        jobId: 'j',
        attemptsMade: 0,
        maxAttempts: 5,
        message: {
          eventId: randomUUID(),
          type: 'ExamPaperPublished',
          version: 1,
          occurredAt: now().toISOString(),
          aggregateId: paper.id,
          aggregateVersion,
          correlationId: randomUUID(),
          causationId: randomUUID(),
          payload: { paperId: paper.id },
        },
      });
    };
    const progress = () => [...store.state.questionProgress.values()];

    await publish({ subject: 'EXEMPLO' }, 2);
    expect(progress()).toMatchObject([{ subject: 'EXEMPLO', correct: false, timesWrong: 1 }]);
    await publish({ correctOption: 'A', answerKeyVersion: 2 }, 3);
    expect(progress()).toMatchObject([{ correct: true, timesWrong: 0, dueOn: null }]);
    await publish({ correctOption: null, answerKeyVersion: 3 }, 4);
    expect(progress()).toMatchObject([{ correct: null }]);
    expect((await read()).items).toMatchObject([{ questionId: first.id, review: null }]);
  });

  it('a reconstrução dá o mesmo resultado da projeção', async () => {
    await answer(first.id, 'A', '2026-10-28T12:00:00Z');
    await answer(second.id, 'A', '2026-10-28T12:00:00Z', 'user-2');
    await complete({ answers: [{ questionId: first.id, selectedOption: 'B' }] });
    await deliver();
    const projected = structuredClone(store.state.questionProgress);

    store.state.questionProgress.clear();
    expect(await rebuildQuestionProgress(store.uow)).toBe(2);
    expect(store.state.questionProgress).toEqual(projected);
  });

  it('pagina só as questões do próprio aluno', async () => {
    await answer(first.id, 'B', '2026-10-28T12:00:00Z');
    await answer(second.id, 'B', '2026-10-28T12:00:00Z');
    await answer(first.id, 'B', '2026-10-28T12:00:00Z', 'user-2');
    await deliver();
    const page = await read({ limit: 1 });
    const next = await read({ limit: 1, after: page.nextAfter ?? undefined });
    expect([...page.items, ...next.items].map((i) => i.questionId)).toEqual([first.id, second.id].sort());
    expect((await read({ limit: 1, after: next.nextAfter ?? undefined }))).toMatchObject({ items: [], nextAfter: null });
    expect((await read({}, 'user-3')).items).toEqual([]);
  });
});
