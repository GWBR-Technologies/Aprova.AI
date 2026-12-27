import { randomUUID } from 'node:crypto';

import Fastify, { type FastifyInstance } from 'fastify';
import pino from 'pino';
import { beforeEach, describe, expect, it } from 'vitest';

import { registerErrorHandler } from '../../src/api/errors.ts';
import { registerContentRoutes } from '../../src/api/routes/queries/content.routes.ts';
import { makeGetEssayThemeListHandler } from '../../src/application/queries/get-essay-theme-list.handler.ts';
import { makeGetEssayThemeHandler } from '../../src/application/queries/get-essay-theme.handler.ts';
import { makeGetExamPaperListHandler } from '../../src/application/queries/get-exam-paper-list.handler.ts';
import { makeGetExamPaperQuestionsHandler } from '../../src/application/queries/get-exam-paper-questions.handler.ts';
import { makeGetPracticeQuestionsHandler } from '../../src/application/queries/get-practice-questions.handler.ts';
import { makeGetTopicListHandler } from '../../src/application/queries/get-topic-list.handler.ts';
import { makeProjectionsProcessor } from '../../src/workers/projections/projections.worker.ts';
import { examplePaper, exampleQuestion, exampleTheme, seedPaper, type StoredQuestion } from '../support/content-memory-store.ts';
import { memoryStore } from '../support/memory-store.ts';

import type { EssayThemeListView } from '@contracts/queries/get-essay-theme-list.query.ts';
import type { ExamPaperListView } from '@contracts/queries/get-exam-paper-list.query.ts';
import type { ExamPaperQuestionsView } from '@contracts/queries/get-exam-paper-questions.query.ts';
import type { PracticeQuestionsView } from '@contracts/queries/get-practice-questions.query.ts';
import type { TopicListView } from '@contracts/queries/get-topic-list.query.ts';

const now = new Date('2026-12-27T12:00:00Z');
const asOf = new Date('2026-12-01T12:00:00Z');
let store: ReturnType<typeof memoryStore>;
let app: FastifyInstance;

beforeEach(() => {
  store = memoryStore(() => asOf);
  app = Fastify();
  app.decorateRequest('correlationId', '');
  registerErrorHandler(app);
  const reads = { reads: store.contentReads, now: () => now };
  registerContentRoutes(app, {
    getEssayThemeList: makeGetEssayThemeListHandler(reads),
    getExamPaperList: makeGetExamPaperListHandler(reads),
    getExamPaperQuestions: makeGetExamPaperQuestionsHandler(reads),
    getPracticeQuestions: makeGetPracticeQuestionsHandler(reads),
    getTopicList: makeGetTopicListHandler(reads),
    getEssayTheme: makeGetEssayThemeHandler({ reads: store.contentReads }),
  });
});

describe('temas de redação', () => {
  const add = (over: Partial<Parameters<typeof exampleTheme>[0]> = {}) => {
    const theme = exampleTheme({ id: randomUUID(), ...over });
    store.state.content.essayThemeView.set(theme.id, { ...theme, asOf });
    return theme;
  };

  it('lista só os publicados do vestibular pedido, do mais recente para o mais antigo', async () => {
    const [old, recent, second] = [add({ year: 2019 }), add({ year: 2021 }), add({ year: 2021, position: 2 })];
    add({ exam: 'fuvest' });
    add({ status: 'withdrawn' });

    const body = (await app.inject({ url: '/essay-themes?exam=enem' })).json<EssayThemeListView>();
    expect(body.items.map((t) => t.themeId)).toEqual([recent.id, second.id, old.id]);
    expect(body.items[0]).toEqual({
      themeId: recent.id,
      exam: 'enem',
      year: 2021,
      application: 'regular',
      position: 1,
      title: recent.title,
      genre: recent.genre,
    });
    expect(body.asOf).toBe(asOf.toISOString());
  });

  it('sem temas, responde lista vazia com o instante da leitura', async () => {
    expect((await app.inject({ url: '/essay-themes?exam=unicamp' })).json()).toEqual({ items: [], asOf: now.toISOString() });
  });

  it('devolve o tema com o aviso de textos de apoio omitidos', async () => {
    const theme = add({ supportTextsOmitted: true });
    expect((await app.inject({ url: `/essay-themes/${theme.id}` })).json()).toEqual({
      themeId: theme.id,
      exam: 'enem',
      year: 2020,
      application: 'regular',
      position: 1,
      title: theme.title,
      genre: theme.genre,
      instructions: theme.instructions,
      supportTexts: [],
      supportTextsOmitted: true,
      sourceUrl: theme.sourceUrl,
      credit: theme.credit,
      version: 1,
      asOf: asOf.toISOString(),
    });
  });

  it('tema retirado ou inexistente responde 404; vestibular ou id inválido, 400', async () => {
    const withdrawn = add({ status: 'withdrawn' });
    const status = async (url: string) => (await app.inject({ url })).statusCode;
    expect(await status(`/essay-themes/${withdrawn.id}`)).toBe(404);
    expect(await status(`/essay-themes/${randomUUID()}`)).toBe(404);
    expect(await status('/essay-themes/abc')).toBe(400);
    expect(await status('/essay-themes?exam=outro')).toBe(400);
    expect(await status('/essay-themes')).toBe(400);
  });
});

describe('provas e questões', () => {
  const get = async <T>(url: string) => (await app.inject({ url })).json<T>();
  const process = () => makeProjectionsProcessor({ uow: store.uow, logger: pino({ level: 'silent' }) });

  /** Grava a prova e entrega ao Worker o evento de publicação ou de retirada. */
  async function publish(paper = examplePaper(), questions?: StoredQuestion[]) {
    const seeded = seedPaper(store.state.content, paper, questions);
    await process()({
      jobId: 'j',
      attemptsMade: 0,
      maxAttempts: 5,
      message: {
        eventId: randomUUID(),
        type: paper.status === 'published' ? 'ExamPaperPublished' : 'ExamPaperWithdrawn',
        version: 1,
        occurredAt: now.toISOString(),
        aggregateId: paper.id,
        aggregateVersion: paper.aggregateVersion,
        correlationId: randomUUID(),
        causationId: randomUUID(),
        payload: { paperId: paper.id },
      },
    });
    return seeded;
  }

  it('só prova completa é oferecida como simulado; a incompleta serve ao treino', async () => {
    const { paper } = await publish();
    const { paper: incomplete, questions } = await publish(examplePaper({ complete: false, year: 2019 }));

    expect((await get<ExamPaperListView>('/exam-papers?exam=enem')).items.map((p) => p.paperId)).toEqual([paper.id]);
    expect((await app.inject({ url: `/exam-papers/${incomplete.id}/questions` })).statusCode).toBe(404);
    expect((await get<PracticeQuestionsView>('/questions?exam=enem')).items.map((q) => q.questionId)).toContain(questions[0]?.id);
  });

  it('o simulado traz as duas línguas e nenhum gabarito nem explicação', async () => {
    const paper = examplePaper({ questionCount: 2 });
    const explanation = [{ kind: 'text' as const, text: 'EXEMPLO: explicação' }];
    await publish(paper, [
      exampleQuestion(paper.id, 2, { explanation }),
      exampleQuestion(paper.id, 1, { foreignLanguage: 'es' }),
      exampleQuestion(paper.id, 1, { foreignLanguage: 'en' }),
    ]);

    const response = await app.inject({ url: `/exam-papers/${paper.id}/questions` });
    const view = response.json<ExamPaperQuestionsView>();
    expect(view.questions.map((q) => [q.number, q.foreignLanguage])).toEqual([[1, 'en'], [1, 'es'], [2, null]]);
    expect(view.paper).toMatchObject({ paperId: paper.id, questionCount: 2 });
    expect(response.body).not.toMatch(/correctOption|answerKey|explica/);
  });

  it('o treino traz o gabarito, pagina e deixa as anuladas de fora', async () => {
    const recent = examplePaper({ year: 2021 });
    const old = examplePaper({ year: 2020 });
    await publish(old, [exampleQuestion(old.id, 1)]);
    await publish(recent, [
      exampleQuestion(recent.id, 10),
      exampleQuestion(recent.id, 9, { answerKeyVersion: 2 }),
      exampleQuestion(recent.id, 11, { correctOption: null }),
    ]);

    const first = await get<PracticeQuestionsView>('/questions?exam=enem&limit=2');
    expect(first.items.map((q) => [q.year, q.number])).toEqual([[2021, 9], [2021, 10]]);
    expect(first.items[0]).toMatchObject({ correctOption: 'B', answerKeyVersion: 2, explanation: null });

    const second = await get<PracticeQuestionsView>(`/questions?exam=enem&limit=2&after=${first.nextAfter}`);
    expect(second.items.map((q) => [q.year, q.number])).toEqual([[2020, 1]]);
    expect(second.nextAfter).toBeNull();
  });

  it('filtra o treino por área e tema, e lista só os temas com questão', async () => {
    const paper = examplePaper();
    const topic = { topicId: randomUUID(), topicName: 'Tema de exemplo', subject: 'Matéria de exemplo' };
    await publish(paper, [
      exampleQuestion(paper.id, 1, topic),
      exampleQuestion(paper.id, 2, { area: 'matematica' }),
      exampleQuestion(paper.id, 3, { topicId: randomUUID(), topicName: 'Só anulada', subject: 'Matéria de exemplo', correctOption: null }),
    ]);

    const numbers = async (filter: string) => (await get<PracticeQuestionsView>(`/questions?exam=enem&${filter}`)).items.map((q) => q.number);
    expect(await numbers('area=matematica')).toEqual([2]);
    expect(await numbers(`topicId=${topic.topicId}`)).toEqual([1]);
    expect((await get<TopicListView>('/topics?exam=enem')).items).toEqual([{ topicId: topic.topicId, subject: topic.subject, name: topic.topicName }]);
    expect((await get<TopicListView>('/topics?exam=enem&subject=Outra')).items).toEqual([]);
  });

  it('prova retirada some das consultas, e um evento atrasado não a traz de volta', async () => {
    const { paper } = await publish();
    await publish({ ...paper, status: 'withdrawn', aggregateVersion: 2 });
    await publish(paper);

    expect((await get<ExamPaperListView>('/exam-papers?exam=enem')).items).toEqual([]);
    expect((await app.inject({ url: `/exam-papers/${paper.id}/questions` })).statusCode).toBe(404);
    expect((await get<PracticeQuestionsView>('/questions?exam=enem')).items).toEqual([]);
  });

  it('valida os parâmetros na borda', async () => {
    for (const url of ['/questions', '/questions?exam=enem&limit=51', '/questions?exam=enem&area=artes', '/exam-papers/abc/questions', '/topics']) {
      expect((await app.inject({ url })).statusCode, url).toBe(400);
    }
  });
});
