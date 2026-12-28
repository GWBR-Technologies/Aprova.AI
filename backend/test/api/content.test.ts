import { randomUUID } from 'node:crypto';

import Fastify, { type FastifyInstance } from 'fastify';
import pino from 'pino';
import { beforeEach, describe, expect, it } from 'vitest';

import { registerErrorHandler } from '../../src/api/errors.ts';
import { registerContentRoutes } from '../../src/api/routes/queries/content.routes.ts';
import { makeGetContentAssetHandler } from '../../src/application/queries/get-content-asset.handler.ts';
import { makeGetContentChangesHandler } from '../../src/application/queries/get-content-changes.handler.ts';
import { makeGetEssayThemeListHandler } from '../../src/application/queries/get-essay-theme-list.handler.ts';
import { makeGetEssayThemeHandler } from '../../src/application/queries/get-essay-theme.handler.ts';
import { makeGetExamPaperListHandler } from '../../src/application/queries/get-exam-paper-list.handler.ts';
import { makeGetExamPaperQuestionsHandler } from '../../src/application/queries/get-exam-paper-questions.handler.ts';
import { makeGetPracticeQuestionsHandler } from '../../src/application/queries/get-practice-questions.handler.ts';
import { makeGetTopicListHandler } from '../../src/application/queries/get-topic-list.handler.ts';
import { makeProjectionsProcessor } from '../../src/workers/projections/projections.worker.ts';
import { PNG } from '../support/content-folder.ts';
import { memoryContentImages } from '../support/content-images.ts';
import { examplePaper, exampleQuestion, exampleTheme, seedPaper, type StoredQuestion } from '../support/content-memory-store.ts';
import { memoryStore } from '../support/memory-store.ts';

import type { ContentChangesView } from '@contracts/queries/get-content-changes.query.ts';
import type { EssayThemeListView } from '@contracts/queries/get-essay-theme-list.query.ts';
import type { ExamPaperListView } from '@contracts/queries/get-exam-paper-list.query.ts';
import type { ExamPaperQuestionsView } from '@contracts/queries/get-exam-paper-questions.query.ts';
import type { PracticeQuestionsView } from '@contracts/queries/get-practice-questions.query.ts';
import type { TopicListView } from '@contracts/queries/get-topic-list.query.ts';

const now = new Date('2026-12-27T12:00:00Z');
const asOf = new Date('2026-12-01T12:00:00Z');
let store: ReturnType<typeof memoryStore>;
let app: FastifyInstance;
let storage: ReturnType<typeof memoryContentImages>;

beforeEach(() => {
  store = memoryStore(() => asOf);
  storage = memoryContentImages();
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
    getContentChanges: makeGetContentChangesHandler({ reads: { current: async () => ({ revision: 5, asOf }), changes: async (page) => ({ papers: [], questions: [], removedPaperIds: [JSON.stringify(page)], removedQuestionIds: [], nextAfter: null }) } }),
    getContentAsset: makeGetContentAssetHandler({ reads: store.contentReads, images: storage.images }),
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

describe('diferenças do acervo', () => {
  const after = `000000000000005-3-${randomUUID()}`;

  it('repassa a revisão e o cursor', async () => {
    const view = (await app.inject({ url: `/content/changes?since=2&schema=1&limit=200&after=${after}` })).json<ContentChangesView>();
    expect(view).toMatchObject({ schemaVersion: 1, revision: 5, reset: false, asOf: asOf.toISOString() });
    expect(JSON.parse(view.removedPaperIds[0] ?? '')).toEqual({ since: 2, after, limit: 200 });
  });

  it.each(['', 'since=1', 'schema=1', 'since=-1&schema=1', 'since=1.5&schema=1', 'since=1&schema=2', 'since=1&schema=1&limit=201', "since=1&schema=1&after=1' OR"])(
    'recusa %s',
    async (query) => {
      expect((await app.inject({ url: `/content/changes?${query}` })).statusCode).toBe(400);
    },
  );
});

describe('imagens das provas', () => {
  /** Projeta uma prova com a imagem no enunciado de uma questão e devolve o assetId. */
  async function publishWithImage(over: Partial<Parameters<typeof examplePaper>[0]> = {}, bytes: Uint8Array = PNG) {
    const assetId = storage.add(bytes);
    const paper = examplePaper(over);
    seedPaper(store.state.content, paper, [exampleQuestion(paper.id, 1, { statement: [{ kind: 'image', assetId, description: 'EXEMPLO: figura' }] })]);
    await project('ExamPaperPublished', paper.id);
    return { assetId, paper };
  }
  const project = (type: 'ExamPaperPublished' | 'ExamPaperWithdrawn' | 'EssayThemePublished', aggregateId: string) => {
    const envelope = { eventId: randomUUID(), version: 1, occurredAt: now.toISOString(), aggregateId, aggregateVersion: 1, correlationId: randomUUID(), causationId: randomUUID() };
    const message =
      type === 'EssayThemePublished' ? { ...envelope, type, payload: { themeId: aggregateId } } : { ...envelope, type, payload: { paperId: aggregateId } };
    return makeProjectionsProcessor({ uow: store.uow, logger: pino({ level: 'silent' }) })({ jobId: 'j', message, attemptsMade: 0, maxAttempts: 5 });
  };
  const get = (assetId: string, headers = {}) => app.inject({ url: `/content-assets/${assetId}`, headers });

  it('devolve o arquivo com o tipo real e cache longo e privado', async () => {
    const jpegBytes = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 7]);
    const [png, jpeg] = [await publishWithImage(), await publishWithImage({ year: 2021 }, jpegBytes)];

    const res = await get(png.assetId);
    expect(res.statusCode).toBe(200);
    expect(res.rawPayload.equals(PNG)).toBe(true);
    expect(res.headers).toMatchObject({ 'content-type': 'image/png', 'cache-control': 'private, max-age=31536000, immutable', etag: `"${png.assetId}"` });
    expect((await get(jpeg.assetId)).headers['content-type']).toBe('image/jpeg');
  });

  it('responde 304 a quem já tem a imagem, sem ler o armazenamento', async () => {
    const { assetId } = await publishWithImage();
    const res = await get(assetId, { 'if-none-match': `"${assetId}"` });
    expect(res.statusCode).toBe(304);
    expect(storage.reads).toEqual([]);
  });

  it('não entrega imagem que nenhum item publicado usa, mesmo guardada ou em cache no app', async () => {
    const orphan = storage.add(PNG);
    expect((await get(orphan)).statusCode).toBe(404);

    const { assetId, paper } = await publishWithImage();
    store.state.content.examPapers.set(paper.id, { ...paper, status: 'withdrawn', aggregateVersion: 2 });
    await project('ExamPaperWithdrawn', paper.id);
    expect((await get(assetId)).statusCode).toBe(404);
    expect((await get(assetId, { 'if-none-match': `"${assetId}"` })).statusCode).toBe(404);
    expect(storage.reads).toEqual([]);
  });

  it('só imagem no enunciado ou nas alternativas exige conexão', async () => {
    const image = [{ kind: 'image' as const, assetId: storage.add(PNG), description: 'EXEMPLO: figura' }];
    const paper = examplePaper();
    const inOption = exampleQuestion(paper.id, 3);
    inOption.options[1] = { id: 'B', content: image };
    seedPaper(store.state.content, paper, [exampleQuestion(paper.id, 1, { statement: image }), exampleQuestion(paper.id, 2, { explanation: image }), inOption]);
    await project('ExamPaperPublished', paper.id);
    const marked = [...store.state.content.questionView.values()].map((q) => [q.number, q.requiresConnection]);
    expect(marked).toEqual([[1, true], [2, false], [3, true]]);
  });

  it('uma imagem usada por dois itens continua disponível quando só um é retirado', async () => {
    const { assetId, paper } = await publishWithImage();
    const theme = exampleTheme({ id: randomUUID(), instructions: [{ kind: 'image', assetId, description: 'EXEMPLO' }] });
    store.state.content.essayThemes.set(theme.id, theme);
    await project('EssayThemePublished', theme.id);
    store.state.content.examPapers.set(paper.id, { ...paper, status: 'withdrawn', aggregateVersion: 2 });
    await project('ExamPaperWithdrawn', paper.id);
    expect((await get(assetId)).statusCode).toBe(200);
  });

  it('armazenamento fora do ar ou sem a imagem publicada responde 503', async () => {
    const { assetId } = await publishWithImage();
    storage.setDown(true);
    expect((await get(assetId)).statusCode).toBe(503);
    storage.setDown(false);
    storage.objects.clear();
    expect((await get(assetId)).json()).toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
  });

  it.each(['nada', 'A'.repeat(64), '..%2F..%2Fetc%2Fpasswd'])('recusa o identificador %s', async (assetId) => {
    expect((await get(assetId)).statusCode).toBe(400);
  });
});
