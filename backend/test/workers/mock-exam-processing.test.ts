import { randomUUID } from 'node:crypto';

import pino from 'pino';
import { beforeEach, describe, expect, it } from 'vitest';

import { makeAnswerQuestionHandler } from '../../src/application/commands/answer-question.handler.ts';
import { makeCompleteMockExamHandler } from '../../src/application/commands/complete-mock-exam.handler.ts';
import { InvalidCommand } from '../../src/application/errors.ts';
import { makeMockExamProcessor } from '../../src/workers/mock-exam-processing/mock-exam-processing.worker.ts';
import { examplePaper, exampleQuestion, seedPaper } from '../support/content-memory-store.ts';
import { answerTo, mockExamOf } from '../support/exam-commands.ts';
import { memoryStore } from '../support/memory-store.ts';

const command = <P>(payload: P) => ({ commandId: randomUUID(), issuedAt: '2026-10-31T12:00:00.000Z', payload });

let store: ReturnType<typeof memoryStore>;
let deps: { uow: ReturnType<typeof memoryStore>['uow']; now: () => Date; newId: () => string };

beforeEach(() => {
  store = memoryStore();
  deps = { uow: store.uow, now: () => new Date('2026-10-31T12:00:00Z'), newId: randomUUID };
});

const processedEvents = () => store.state.outbox.filter((r) => r.message.type === 'MockExamProcessed');

/** Entrega ao Worker os eventos de conclusão do outbox, inclusive os já entregues. */
async function deliver() {
  const process = makeMockExamProcessor({ ...deps, logger: pino({ level: 'silent' }) });
  for (const { message } of [...store.state.outbox]) {
    if (message.type === 'MockExamCompleted' || message.type === 'MockExamRegradeRequested') await process({ jobId: 'j', message, attemptsMade: 0, maxAttempts: 5 });
  }
}

describe('simulado', () => {
  const paper = examplePaper({ questionCount: 2 });
  const english = exampleQuestion(paper.id, 1, { foreignLanguage: 'en', correctOption: 'A' });
  const spanish = exampleQuestion(paper.id, 1, { foreignLanguage: 'es', correctOption: 'B' });
  const common = exampleQuestion(paper.id, 2, { correctOption: 'C' });
  const complete = (payload: Parameters<typeof mockExamOf>[1]) => {
    const cmd = command(mockExamOf(paper.id, { foreignLanguage: 'es', ...payload }));
    return makeCompleteMockExamHandler(deps)('user-1', cmd).then(() => cmd.payload.mockExamId);
  };
  const resultOf = (id: string) => store.state.mockExams.get(id)?.result;

  beforeEach(() => {
    seedPaper(store.state.content, { ...paper }, [{ ...english }, { ...spanish }, { ...common }]);
  });

  it('corrige as questões da língua escolhida, com um resultado mesmo entregue duas vezes', async () => {
    const id = await complete({ answers: [{ questionId: spanish.id, selectedOption: 'B' }] });
    await deliver();
    await deliver();

    expect(resultOf(id)).toMatchObject({
      paper: { paperId: paper.id, version: 1 },
      foreignLanguage: 'es',
      correct: 1,
      total: 2,
      wrong: [{ questionId: common.id, selectedOption: null, correctOption: 'C' }],
      durationSeconds: 40 * 60,
      recalculated: false,
    });
    expect(store.state.mockExams.get(id)).toMatchObject({ status: 'completed', version: 2 });
    expect(processedEvents()).toHaveLength(1);
  });

  it('gabarito corrigido refaz o resultado e avisa só quando ele muda', async () => {
    const id = await complete({ answers: [{ questionId: spanish.id, selectedOption: 'B' }] });
    await deliver();
    const { message } = store.state.outbox[0] ?? {};
    if (message?.type !== 'MockExamCompleted') throw new Error('evento de conclusão ausente');
    const again = () => store.uow.run((tx) => tx.outbox.add({ ...message, type: 'MockExamRegradeRequested', eventId: randomUUID(), correlationId: randomUUID() }));

    await again();
    await deliver();
    expect(processedEvents()).toHaveLength(1);

    Object.assign(store.state.content.questions.get(spanish.id) ?? {}, { correctOption: 'A', answerKeyVersion: 2 });
    await again();
    await deliver();
    expect(resultOf(id)).toMatchObject({ correct: 0, recalculated: true, wrong: [{ questionId: spanish.id, answerKeyVersion: 2 }, {}] });
    expect(processedEvents()).toHaveLength(2);
  });

  it('prova retirada não impede a correção de quem a fez offline', async () => {
    store.state.content.examPapers.set(paper.id, { ...paper, status: 'withdrawn' });
    const id = await complete({});
    await deliver();
    expect(resultOf(id)).toMatchObject({ correct: 0, total: 2 });
  });

  it('questão que saiu da prova só conta para quem a recebeu', async () => {
    Object.assign(store.state.content.questions.get(common.id) ?? {}, { published: false });
    const withIt = await complete({ answers: [{ questionId: common.id, selectedOption: 'C' }] });
    const withoutIt = await complete({});
    await deliver();
    expect(resultOf(withIt)).toMatchObject({ correct: 1, total: 2 });
    expect(resultOf(withoutIt)).toMatchObject({ correct: 0, total: 1 });
  });

  it.each([
    ['prova inexistente', { paperId: randomUUID() }],
    ['língua não escolhida', { foreignLanguage: null }],
    ['resposta da outra língua', { answers: [{ questionId: english.id, selectedOption: 'A' as const }] }],
    ['questão de outra prova', { answers: [{ questionId: randomUUID(), selectedOption: 'A' as const }] }],
  ])('recusa %s', async (_, payload) => {
    await expect(complete(payload)).rejects.toBeInstanceOf(InvalidCommand);
    expect(store.state.mockExams.size).toBe(0);
  });

  it('na última tentativa copia o evento para a dead-letter uma vez e deixa o simulado em processamento', async () => {
    const id = await complete({});
    store.state.content.examPapers.delete(paper.id);
    const message = store.state.outbox[0]?.message;
    if (!message) throw new Error('evento de conclusão ausente');
    const process = makeMockExamProcessor({ ...deps, logger: pino({ level: 'silent' }) });
    const last = () => process({ jobId: 'j', message, attemptsMade: 4, maxAttempts: 5 });

    await expect(last()).rejects.toThrow('Prova do simulado não encontrada');
    await expect(last()).rejects.toThrow('Prova do simulado não encontrada');
    expect(store.state.outbox.filter((r) => r.message.type === 'MessageDeadLettered')).toHaveLength(1);
    expect(store.state.mockExams.get(id)?.status).toBe('processing');
  });
});

describe('resposta de treino', () => {
  const answer = (payload: ReturnType<typeof answerTo>, commandId: string = randomUUID()) =>
    makeAnswerQuestionHandler(deps)('user-1', { ...command(payload), commandId });

  it('grava alternativa e versão do gabarito, uma vez por commandId', async () => {
    const questionId = seedPaper(store.state.content).questions[0]?.id ?? '';
    const commandId = randomUUID();
    await answer(answerTo(questionId), commandId);
    await answer(answerTo(questionId), commandId);
    expect(store.state.questionAnswers).toEqual([
      { id: commandId, userId: 'user-1', questionId, selectedOption: 'A', answerKeyVersion: 1, answeredAt: new Date('2026-10-31T12:00:00Z') },
    ]);
  });

  it('recusa questão inexistente, alternativa ausente e versão de gabarito futura', async () => {
    const published = seedPaper(store.state.content).questions[0]?.id ?? '';
    const invalid = [answerTo(randomUUID()), answerTo(published, { selectedOption: 'E' }), answerTo(published, { answerKeyVersion: 2 })];
    for (const payload of invalid) await expect(answer(payload)).rejects.toBeInstanceOf(InvalidCommand);
    expect(store.state.questionAnswers).toEqual([]);
  });

  it('aceita a questão retirada, que o aluno pode ter respondido sem conexão', async () => {
    const paper = examplePaper({ status: 'withdrawn' });
    const [question] = seedPaper(store.state.content, paper, [exampleQuestion(paper.id, 1, { published: false })]).questions;
    await answer(answerTo(question?.id ?? ''));
    expect(store.state.questionAnswers).toHaveLength(1);
  });
});
