import { randomUUID } from 'node:crypto';

import type { FastifyInstance } from 'fastify';
import pino from 'pino';
import { describe, expect, it, vi } from 'vitest';

import { buildServer, type ApiDeps } from '../../src/api/server.ts';
import { makeReceiveBillingNoticeHandler } from '../../src/application/billing/receive-billing-notice.handler.ts';
import { makeAnswerQuestionHandler } from '../../src/application/commands/answer-question.handler.ts';
import { makeCompleteMockExamHandler } from '../../src/application/commands/complete-mock-exam.handler.ts';
import { makeCreateEssayUploadHandler } from '../../src/application/commands/create-essay-upload.handler.ts';
import { makeRecordRoutineProgressHandler } from '../../src/application/commands/record-routine-progress.handler.ts';
import { makeRecordConsentHandler } from '../../src/application/commands/record-consent.handler.ts';
import { makeRefreshEntitlementsHandler } from '../../src/application/commands/refresh-entitlements.handler.ts';
import { makeRegisterPushTokenHandler } from '../../src/application/commands/register-push-token.handler.ts';
import { makeRequestAccountDeletionHandler } from '../../src/application/commands/request-account-deletion.handler.ts';
import { makeSaveStudyScheduleHandler } from '../../src/application/commands/save-study-schedule.handler.ts';
import { makeSubmitEssayHandler } from '../../src/application/commands/submit-essay.handler.ts';
import { makeSubmitFeedbackHandler } from '../../src/application/commands/submit-feedback.handler.ts';
import { makeUpdateStudyProfileHandler } from '../../src/application/commands/update-study-profile.handler.ts';
import { AccountDeleting, AccountNotFound, Unauthenticated } from '../../src/application/errors.ts';
import { makeGetEssayThemeListHandler } from '../../src/application/queries/get-essay-theme-list.handler.ts';
import { makeGetEssayThemeHandler } from '../../src/application/queries/get-essay-theme.handler.ts';
import { makeGetContentAssetHandler } from '../../src/application/queries/get-content-asset.handler.ts';
import { makeGetContentChangesHandler } from '../../src/application/queries/get-content-changes.handler.ts';
import { makeGetConsentsHandler } from '../../src/application/queries/get-consents.handler.ts';
import { makeGetEssayHandler } from '../../src/application/queries/get-essay.handler.ts';
import { makeGetEssayListHandler } from '../../src/application/queries/get-essay-list.handler.ts';
import { makeGetExamPaperListHandler } from '../../src/application/queries/get-exam-paper-list.handler.ts';
import { makeGetExamPaperQuestionsHandler } from '../../src/application/queries/get-exam-paper-questions.handler.ts';
import { makeGetFocusSummaryHandler } from '../../src/application/queries/get-focus-summary.handler.ts';
import { makeGetMockExamHistoryHandler } from '../../src/application/queries/get-mock-exam-history.handler.ts';
import { makeGetMockExamResultHandler } from '../../src/application/queries/get-mock-exam-result.handler.ts';
import { makeGetPerformanceSummaryHandler } from '../../src/application/queries/get-performance-summary.handler.ts';
import { makeGetPracticeQuestionsHandler } from '../../src/application/queries/get-practice-questions.handler.ts';
import { makeGetQuestionProgressHandler } from '../../src/application/queries/get-question-progress.handler.ts';
import { makeGetStudyProfileHandler } from '../../src/application/queries/get-study-profile.handler.ts';
import { makeGetStudyScheduleHandler } from '../../src/application/queries/get-study-schedule.handler.ts';
import { makeGetStudyStreakHandler } from '../../src/application/queries/get-study-streak.handler.ts';
import { makeGetTopicListHandler } from '../../src/application/queries/get-topic-list.handler.ts';
import { quotaPeriod } from '../../src/domain/essay/quota-period.ts';
import { localDay } from '../../src/domain/study/local-day.ts';
import { studyStreak } from '../../src/domain/study/study-streak.ts';
import { unconfiguredContentImages } from '../../src/infrastructure/storage/unconfigured.content-image.adapter.ts';
import { unconfiguredEssayImages } from '../../src/infrastructure/storage/unconfigured.essay-image.adapter.ts';
import { seedPaper } from '../support/content-memory-store.ts';
import { exampleResult } from '../support/essay-ai.ts';
import { memoryEssayImages } from '../support/essay-images.ts';
import { answerTo, mockExamOf } from '../support/exam-commands.ts';
import { memoryStore, TEST_CONSENT_VERSION, TEST_ESSAY_RULES } from '../support/memory-store.ts';

import type { ApiError } from '@contracts/api-error.ts';
import type { LoginRequest } from '@contracts/auth/auth.ts';
import type { ConsentsView } from '@contracts/queries/get-consents.query.ts';
import type { EssayListView } from '@contracts/queries/get-essay-list.query.ts';
import type { EssayUploadTicket } from '@contracts/uploads/essay-upload.ts';

const tokens = { accessToken: 'a', accessTokenExpiresAt: '2026-10-31T12:15:00.000Z', refreshToken: 'r' };

function deps(overrides: Partial<ApiDeps> = {}, store = memoryStore(), storage = memoryEssayImages()): ApiDeps {
  const essays = { images: storage.images, rules: TEST_ESSAY_RULES };
  const commandDeps = { uow: store.uow, now: () => new Date(), newId: randomUUID };
  return {
    commands: {
      answerQuestion: makeAnswerQuestionHandler(commandDeps),
      recordRoutineProgress: makeRecordRoutineProgressHandler(commandDeps),
      completeMockExam: makeCompleteMockExamHandler(commandDeps),
      updateStudyProfile: makeUpdateStudyProfileHandler(commandDeps),
      saveStudySchedule: makeSaveStudyScheduleHandler(commandDeps),
      submitEssay: makeSubmitEssayHandler({ ...commandDeps, ...essays, maxImageBytes: 100 }),
      registerPushToken: makeRegisterPushTokenHandler(commandDeps),
      requestAccountDeletion: makeRequestAccountDeletionHandler({ ...commandDeps, logger: pino({ level: 'silent' }), revocation: null }),
      recordConsent: makeRecordConsentHandler({ ...commandDeps, versions: { essay_ai: TEST_CONSENT_VERSION } }),
      submitFeedback: makeSubmitFeedbackHandler(commandDeps),
      refreshEntitlements: makeRefreshEntitlementsHandler(commandDeps),
    },
    createEssayUpload: makeCreateEssayUploadHandler({ ...commandDeps, ...essays, ttlMs: 600_000 }),
    essayLimits: { maxPages: 4, maxImageBytes: 100 },
    logger: pino({ level: 'silent' }),
    bodyLimitBytes: 64 * 1024,
    verifyAccessToken: async (token) => (token === 'valid' ? 'user-1' : null),
    ready: async () => true,
    auth: {
      login: async () => tokens,
      refresh: async () => {
        throw new Unauthenticated();
      },
      logout: async () => undefined,
    },
    queries: {
      getEntitlements: async () => ({ plan: 'FREE', essayQuota: null, subscription: null, asOf: '2026-10-31T12:00:00.000Z' }),
      getConsents: makeGetConsentsHandler({ consents: store.consents, now: () => new Date(), versions: { essay_ai: TEST_CONSENT_VERSION } }),
      getEssay: makeGetEssayHandler({ reads: store.reads }),
      getEssayList: makeGetEssayListHandler({ reads: store.reads, now: () => new Date() }),
      getPerformanceSummary: makeGetPerformanceSummaryHandler({ reads: { accuracy: async () => [], mockExams: async () => [], essays: async () => [], focusSince: async () => [] }, now: () => new Date(), dayOf: localDay }),
      getQuestionProgress: makeGetQuestionProgressHandler({ reads: store.questionProgressReads, now: () => new Date() }),
      getMockExamHistory: makeGetMockExamHistoryHandler({ reads: store.reads, now: () => new Date() }),
      getMockExamResult: makeGetMockExamResultHandler({ reads: store.reads }),
      getStudyProfile: makeGetStudyProfileHandler({ reads: store.studyReads, now: () => new Date() }),
      getStudySchedule: makeGetStudyScheduleHandler({ reads: store.studyReads, now: () => new Date() }),
      getFocusSummary: makeGetFocusSummaryHandler({ reads: store.studyReads, now: () => new Date(), dayOf: localDay }),
      getStudyStreak: makeGetStudyStreakHandler({ reads: store.studyDayReads, now: () => new Date(), dayOf: localDay, streakOf: studyStreak }),
      getEssayThemeList: makeGetEssayThemeListHandler({ reads: store.contentReads, now: () => new Date() }),
      getEssayTheme: makeGetEssayThemeHandler({ reads: store.contentReads }),
      getExamPaperList: makeGetExamPaperListHandler({ reads: store.contentReads, now: () => new Date() }),
      getExamPaperQuestions: makeGetExamPaperQuestionsHandler({ reads: store.contentReads }),
      getPracticeQuestions: makeGetPracticeQuestionsHandler({ reads: store.contentReads, now: () => new Date() }),
      getContentChanges: makeGetContentChangesHandler({ reads: { current: async () => ({ revision: 0, asOf: new Date() }), changes: async () => { throw new Error('nada publicado'); } } }),
      getContentAsset: makeGetContentAssetHandler({ reads: store.contentReads, images: unconfiguredContentImages() }),
      getTopicList: makeGetTopicListHandler({ reads: store.contentReads, now: () => new Date() }),
    },
    ...overrides,
  };
}

const auth = { authorization: 'Bearer valid' };

describe('operação', () => {
  it('responde liveness e readiness', async () => {
    const app = await buildServer(deps({ ready: async () => false, version: 'abc1234' }));
    expect((await app.inject({ url: '/healthz' })).statusCode).toBe(200);
    const readyz = await app.inject({ url: '/readyz' });
    expect(readyz.statusCode).toBe(503);
    expect(readyz.json()).toEqual({ status: 'unavailable', version: 'abc1234' });
  });
});

describe('autenticação', () => {
  it('exige token de acesso nas rotas /v1', async () => {
    const app = await buildServer(deps());
    const missing = await app.inject({ url: '/v1/me/entitlements' });
    const invalid = await app.inject({ url: '/v1/me/entitlements', headers: { authorization: 'Bearer forjado' } });

    const study = await Promise.all(['profile', 'schedule'].map((name) => app.inject({ url: `/v1/me/study-${name}` })));
    const focus = await app.inject({ url: '/v1/me/focus-summary' });

    for (const res of [missing, invalid, ...study, focus]) {
      const body = res.json<ApiError>();
      expect(res.statusCode).toBe(401);
      expect(body.code).toBe('UNAUTHENTICATED');
      expect(body.correlationId).toMatch(/^[0-9a-f-]{36}$/);
    }
  });

  it('faz login e recusa corpo inválido', async () => {
    const app = await buildServer(deps());
    const ok = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { provider: 'google', idToken: 'x' } });
    const bad = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { provider: 'facebook', idToken: 'x' } });

    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual(tokens);
    expect(bad.statusCode).toBe(400);
    expect(bad.json<ApiError>()).toMatchObject({ code: 'VALIDATION_FAILED', details: { fields: ['provider'] } });
  });

  it('RequestAccountDeletion responde 202 e a conta deixa de aceitar comandos', async () => {
    const store = memoryStore();
    store.state.users.set('google|aluno', 'user-1');
    const app = await buildServer(deps({}, store));
    const send = (name: string, payload: unknown) =>
      app.inject({
        method: 'POST',
        url: `/v1/commands/${name}`,
        headers: { authorization: 'Bearer valid' },
        payload: { commandId: randomUUID(), issuedAt: '2026-10-31T12:00:00Z', payload },
      });

    expect((await send('request-account-deletion', { appleAuthorizationCode: '' })).statusCode).toBe(400);
    expect((await send('request-account-deletion', {})).statusCode).toBe(202);
    const refused = await send('register-push-token', { token: 'ExponentPushToken[aparelho]' });
    expect(refused.statusCode).toBe(401);
    expect(refused.json<ApiError>().code).toBe('UNAUTHENTICATED');
    const replay = await send('request-account-deletion', {});
    expect(replay.statusCode).toBe(202);
    expect(replay.headers['idempotent-replayed']).toBe('true');
  });

  it('o login de uma conta em exclusão recebe 409 com o motivo', async () => {
    const login = async () => {
      throw new AccountDeleting();
    };
    const app = await buildServer(deps({ auth: { ...deps().auth, login } }));
    const res = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { provider: 'google', idToken: 'x' } });
    expect(res.statusCode).toBe(409);
    expect(res.json<ApiError>()).toMatchObject({ code: 'ACCOUNT_DELETING', message: expect.stringContaining('em andamento') });
  });

  it('o login que não cria conta chega ao handler e recebe 404 com o motivo', async () => {
    const received: LoginRequest[] = [];
    const login = async (request: LoginRequest) => {
      received.push(request);
      throw new AccountNotFound();
    };
    const app = await buildServer(deps({ auth: { ...deps().auth, login } }));
    const payload = { provider: 'google', idToken: 'x', createIfMissing: false };
    const res = await app.inject({ method: 'POST', url: '/v1/auth/login', payload });

    expect(received).toEqual([payload]);
    expect(res.statusCode).toBe(404);
    expect(res.json<ApiError>()).toMatchObject({ code: 'ACCOUNT_NOT_FOUND', message: expect.stringContaining('mesmo login') });
  });

  it('traduz refresh recusado em 401 e logout em 204', async () => {
    const app = await buildServer(deps());
    const refresh = await app.inject({ method: 'POST', url: '/v1/auth/refresh', payload: { refreshToken: 'r' } });
    const logout = await app.inject({ method: 'POST', url: '/v1/auth/logout', payload: { refreshToken: 'r' } });

    expect(refresh.statusCode).toBe(401);
    expect(logout.statusCode).toBe(204);
  });

  it('limita tentativas de login por IP', async () => {
    const app = await buildServer(deps());
    let last = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { provider: 'google', idToken: 'x' } });
    for (let i = 0; i < 20; i += 1) {
      last = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { provider: 'google', idToken: 'x' } });
    }

    expect(last.statusCode).toBe(429);
    expect(last.json<ApiError>().code).toBe('RATE_LIMITED');
    expect(last.headers['retry-after']).toBeDefined();
  });
});

describe('erros', () => {
  it.each(['0000-01-01T00:00:00Z', '9999-12-31T23:59:59-23:59'])('recusa a data %s, que o banco não guarda', async (issuedAt) => {
    const app = await buildServer(deps());
    const res = await app.inject({ method: 'POST', url: '/v1/commands/refresh-entitlements', headers: auth, payload: { commandId: randomUUID(), issuedAt, payload: {} } });
    expect(res.json<ApiError>()).toMatchObject({ code: 'VALIDATION_FAILED', details: { fields: ['issuedAt'] } });
  });

  it('responde JSON malformado com VALIDATION_FAILED', async () => {
    const app = await buildServer(deps());
    const res = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: '{"provider":',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json<ApiError>().code).toBe('VALIDATION_FAILED');
  });

  it('esconde detalhes de falha inesperada', async () => {
    const app = await buildServer(
      deps({
        queries: {
          ...deps().queries,
          getEntitlements: async () => {
            throw new Error('senha=segredo na string de conexão');
          },
        },
      }),
    );
    const res = await app.inject({ url: '/v1/me/entitlements', headers: auth });

    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain('segredo');
    expect(res.json<ApiError>().code).toBe('INTERNAL_ERROR');
  });

  it('responde 404 padronizado em rota desconhecida', async () => {
    const app = await buildServer(deps());
    const res = await app.inject({ url: '/v1/nada', headers: auth });
    expect(res.statusCode).toBe(404);
    expect(res.json<ApiError>().code).toBe('NOT_FOUND');
  });
});

describe('comandos', () => {
  const command = (payload: unknown, commandId = randomUUID()) => ({ commandId, issuedAt: '2026-10-31T12:00:00.000Z', payload });

  it('responde 202 e repete a mesma resposta num reenvio', async () => {
    const store = memoryStore();
    const app = await buildServer(deps({}, store));
    const { questions } = seedPaper(store.state.content);
    const body = command(answerTo(questions[0]?.id ?? ''));
    const first = await app.inject({ method: 'POST', url: '/v1/commands/answer-question', headers: auth, payload: body });
    const replay = await app.inject({ method: 'POST', url: '/v1/commands/answer-question', headers: auth, payload: body });

    expect(first.statusCode).toBe(202);
    expect(first.json()).toMatchObject({ commandId: body.commandId, status: 'accepted' });
    expect(first.headers['idempotent-replayed']).toBeUndefined();
    expect(replay.statusCode).toBe(202);
    expect(replay.json()).toEqual(first.json());
    expect(replay.headers['idempotent-replayed']).toBe('true');
  });

  it('responde 409 quando o mesmo commandId chega com outro payload', async () => {
    const store = memoryStore();
    const app = await buildServer(deps({}, store));
    const questionId = seedPaper(store.state.content).questions[0]?.id ?? '';
    const commandId = randomUUID();
    await app.inject({ method: 'POST', url: '/v1/commands/answer-question', headers: auth, payload: command(answerTo(questionId), commandId) });
    const conflict = await app.inject({ method: 'POST', url: '/v1/commands/answer-question', headers: auth, payload: command(answerTo(questionId, { selectedOption: 'B' }), commandId) });

    expect(conflict.statusCode).toBe(409);
    expect(conflict.json<ApiError>()).toMatchObject({ code: 'COMMAND_ID_CONFLICT', correlationId: commandId });
  });

  it('valida o envelope e o payload na borda', async () => {
    const app = await buildServer(deps());
    const badId = await app.inject({ method: 'POST', url: '/v1/commands/answer-question', headers: auth, payload: { ...command(answerTo(randomUUID())), commandId: '123' } });
    const noExamId = await app.inject({ method: 'POST', url: '/v1/commands/complete-mock-exam', headers: auth, payload: command({ ...mockExamOf(randomUUID()), mockExamId: undefined }) });
    const noAuth = await app.inject({ method: 'POST', url: '/v1/commands/answer-question', payload: command({}) });

    expect(badId.statusCode).toBe(400);
    expect(noExamId.json<ApiError>()).toMatchObject({ code: 'VALIDATION_FAILED', details: { fields: ['payload.mockExamId'] } });
    expect(noAuth.statusCode).toBe(401);
  });

  it('recusa mockExamId reutilizado por outro comando', async () => {
    const store = memoryStore();
    const app = await buildServer(deps({}, store));
    const exam = mockExamOf(seedPaper(store.state.content).paper.id);
    const first = await app.inject({ method: 'POST', url: '/v1/commands/complete-mock-exam', headers: auth, payload: command(exam) });
    const reused = await app.inject({ method: 'POST', url: '/v1/commands/complete-mock-exam', headers: auth, payload: command(exam) });

    expect(first.statusCode).toBe(202);
    expect(reused.statusCode).toBe(400);
  });
});

describe('SubmitEssay pela API', () => {
  function essayApi(overrides: Partial<ApiDeps> = {}) {
    const store = memoryStore();
    const storage = memoryEssayImages();
    store.acceptAi('user-1');
    const themeId = store.addTheme();
    const send = async (payload: Record<string, unknown> = {}, uploaded = 1) => {
      const essayId = randomUUID();
      storage.upload('user-1', essayId, uploaded);
      const app = await buildServer(deps(overrides, store, storage));
      return app.inject({
        method: 'POST',
        url: '/v1/commands/submit-essay',
        headers: auth,
        payload: { commandId: randomUUID(), issuedAt: '2026-10-31T12:00:00.000Z', payload: { essayId, themeId, pageCount: 1, ...payload } },
      });
    };
    return { store, storage, send };
  }

  it('responde 403 PREMIUM_REQUIRED para quem não é Premium', async () => {
    const res = await essayApi().send();
    expect(res.statusCode).toBe(403);
    expect(res.json<ApiError>().code).toBe('PREMIUM_REQUIRED');
  });

  it('aceita a redação do Premium e informa a cota esgotada com limit, used e resetsAt', async () => {
    const { store, send } = essayApi();
    store.setPlan('user-1', 'PREMIUM');
    store.state.quota.set(`user-1|${quotaPeriod(new Date())}`, 4);

    expect((await send()).statusCode).toBe(202);
    const rejected = await send();
    expect(rejected.statusCode).toBe(403);
    expect(rejected.json<ApiError>()).toMatchObject({ code: 'ESSAY_QUOTA_EXCEEDED', details: { limit: 5, used: 5 } });
  });

  it('responde 403 CONSENT_REQUIRED sem o aceite para a IA', async () => {
    const { store, send } = essayApi();
    store.setPlan('user-1', 'PREMIUM');
    store.acceptAi('user-1', undefined, false);
    const res = await send();
    expect(res.statusCode).toBe(403);
    expect(res.json<ApiError>().code).toBe('CONSENT_REQUIRED');
  });

  it('informa as páginas que faltam com 409 e o armazenamento fora do ar com 503', async () => {
    const { store, storage, send } = essayApi();
    store.setPlan('user-1', 'PREMIUM');

    const missing = await send({ pageCount: 3 });
    expect(missing.statusCode).toBe(409);
    expect(missing.json<ApiError>()).toMatchObject({ code: 'ESSAY_PAGES_MISSING', details: { missingPages: [2, 3] } });

    storage.setDown(true);
    const down = await send();
    expect(down.statusCode).toBe(503);
    expect(down.json<ApiError>().code).toBe('SERVICE_UNAVAILABLE');
  });

  it('informa o limite diário em RATE_LIMITED', async () => {
    const { store, send } = essayApi();
    store.setPlan('user-1', 'PREMIUM');
    for (let i = 0; i < 10; i += 1) {
      expect((await send()).statusCode).toBe(202);
      for (const essay of store.state.essays.values()) essay.status = 'completed';
      store.state.quota.clear();
    }
    const res = await send();
    expect(res.statusCode).toBe(429);
    expect(res.json<ApiError>()).toMatchObject({ code: 'RATE_LIMITED', details: { dailyLimit: 10 } });
  });

  it('recusa número de páginas fora do limite, tema inválido e o texto digitado do contrato antigo', async () => {
    const { store, send } = essayApi();
    store.setPlan('user-1', 'PREMIUM');
    const cases: [Record<string, unknown>, string][] = [
      [{ pageCount: 0 }, 'payload.pageCount'],
      [{ pageCount: 5 }, 'payload.pageCount'],
      [{ pageCount: 1.5 }, 'payload.pageCount'],
      [{ themeId: 'tema' }, 'payload.themeId'],
      [{ text: 'Redação digitada.', themeId: undefined, pageCount: undefined }, 'payload.themeId'],
    ];
    for (const [payload, field] of cases) {
      const res = await send(payload);
      expect(res.statusCode).toBe(400);
      expect(res.json<ApiError>().details).toMatchObject({ fields: expect.arrayContaining([field]) });
    }
  });
});

// O app repete o envio inteiro: pede as autorizações das páginas de novo e reenvia o mesmo comando.
describe('nova tentativa de envio da redação pela API', () => {
  async function retryApi() {
    const store = memoryStore();
    const storage = memoryEssayImages();
    store.acceptAi('user-1');
    store.setPlan('user-1', 'PREMIUM');
    const app = await buildServer(deps({}, store, storage));
    const essayId = randomUUID();
    const command = {
      commandId: randomUUID(),
      issuedAt: '2026-10-31T12:00:00.000Z',
      payload: { essayId, themeId: store.addTheme(), pageCount: 2 },
    };
    const post = (url: string, payload: object) => app.inject({ method: 'POST', url, headers: auth, payload });
    return {
      store,
      storage,
      essayId,
      requestUpload: (page: number) => post('/v1/essay-uploads', { essayId, page, sizeBytes: 100 }),
      submit: () => post('/v1/commands/submit-essay', command),
      quotaUsed: () => store.state.quota.get(`user-1|${quotaPeriod(new Date())}`) ?? 0,
    };
  }

  it('com o 202 perdido, a página responde VALIDATION_FAILED e o mesmo comando devolve o 202 original', async () => {
    const { store, storage, essayId, requestUpload, submit, quotaUsed } = await retryApi();
    store.state.quota.set(`user-1|${quotaPeriod(new Date())}`, 4);
    storage.upload('user-1', essayId, 2);
    const lost = await submit();
    expect(lost.statusCode).toBe(202);

    // O estado mudou desde o primeiro envio: era a última correção do mês, e o Worker já apagou as fotos.
    store.setPlan('user-1', 'FREE');
    store.acceptAi('user-1', undefined, false);
    storage.objects.clear();

    const refused = await requestUpload(1);
    expect(refused.statusCode).toBe(400);
    expect(refused.json<ApiError>().code).toBe('VALIDATION_FAILED');

    const replay = await submit();
    expect(replay.statusCode).toBe(202);
    expect(replay.json()).toEqual(lost.json());
    expect(quotaUsed()).toBe(5);
    expect(store.state.essays.size).toBe(1);
    expect(store.state.outbox).toHaveLength(1);
  });

  it('depois de ESSAY_PAGES_MISSING, aceita as páginas de novo e o mesmo comando, gastando a cota uma vez', async () => {
    const { store, storage, essayId, requestUpload, submit, quotaUsed } = await retryApi();
    storage.upload('user-1', essayId, 1);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const missing = await submit();
      expect(missing.statusCode).toBe(409);
      expect(missing.json<ApiError>()).toMatchObject({ code: 'ESSAY_PAGES_MISSING', details: { missingPages: [2] } });
      expect(quotaUsed()).toBe(0);
    }

    for (const page of [1, 2]) expect((await requestUpload(page)).statusCode).toBe(200);
    storage.upload('user-1', essayId, 2);

    expect((await submit()).statusCode).toBe(202);
    expect((await submit()).statusCode).toBe(202);
    expect(quotaUsed()).toBe(1);
    expect(store.state.essays.size).toBe(1);
    expect(store.state.outbox).toHaveLength(1);
  });
});

describe('envio de página pela API', () => {
  const request = (payload: Record<string, unknown> = {}) => ({
    method: 'POST' as const,
    url: '/v1/essay-uploads',
    headers: auth,
    payload: { essayId: randomUUID(), page: 1, sizeBytes: 100, ...payload },
  });

  it('devolve a autorização do Premium e ignora um userId no corpo', async () => {
    const store = memoryStore();
    store.acceptAi('user-1');
    const storage = memoryEssayImages();
    store.setPlan('user-1', 'PREMIUM');
    const app = await buildServer(deps({}, store, storage));
    const res = await app.inject(request({ userId: 'user-2' }));

    expect(res.statusCode).toBe(200);
    const ticket = res.json<EssayUploadTicket>();
    expect(ticket).toEqual({ url: expect.any(String), fields: expect.any(Object), expiresAt: expect.stringMatching(/Z$/) });
    expect(storage.signed[0]?.page.userId).toBe('user-1');
  });

  it('recusa sem Premium, sem token de acesso e fora dos limites de página e tamanho', async () => {
    const store = memoryStore();
    store.acceptAi('user-1');
    const app = await buildServer(deps({}, store));
    expect((await app.inject(request())).json<ApiError>().code).toBe('PREMIUM_REQUIRED');
    expect((await app.inject({ ...request(), headers: {} })).statusCode).toBe(401);

    store.setPlan('user-1', 'PREMIUM');
    for (const [payload, field] of [[{ page: 0 }, 'page'], [{ page: 5 }, 'page'], [{ sizeBytes: 0 }, 'sizeBytes'], [{ sizeBytes: 101 }, 'sizeBytes']] as const) {
      const res = await app.inject(request(payload));
      expect(res.statusCode).toBe(400);
      expect(res.json<ApiError>()).toMatchObject({ code: 'VALIDATION_FAILED', details: { fields: [field] } });
    }
  });

  it('responde 503 enquanto o armazenamento não está configurado', async () => {
    const store = memoryStore();
    store.acceptAi('user-1');
    store.setPlan('user-1', 'PREMIUM');
    const app = await buildServer(deps({}, store, { ...memoryEssayImages(), images: unconfiguredEssayImages() }));
    const res = await app.inject(request());
    expect(res.statusCode).toBe(503);
    expect(res.json<ApiError>().code).toBe('SERVICE_UNAVAILABLE');
  });

  it('limita os pedidos por usuário', async () => {
    const store = memoryStore();
    store.acceptAi('user-1');
    store.setPlan('user-1', 'PREMIUM');
    const app = await buildServer(deps({}, store));
    const statuses: number[] = [];
    for (let i = 0; i < 31; i += 1) statuses.push((await app.inject(request())).statusCode);
    expect(statuses.filter((s) => s === 200)).toHaveLength(30);
    expect(statuses.at(-1)).toBe(429);
  });
});

describe('consentimento pela API', () => {
  const record = (payload: Record<string, unknown>) => ({
    method: 'POST' as const,
    url: '/v1/commands/record-consent',
    headers: auth,
    payload: { commandId: randomUUID(), issuedAt: '2026-10-31T12:00:00.000Z', payload },
  });

  it('registra aceite e revogação sem reescrever o histórico, e GetConsents mostra o vigente', async () => {
    const store = memoryStore();
    const app = await buildServer(deps({}, store));
    const read = async () => (await app.inject({ url: '/v1/me/consents', headers: auth })).json<ConsentsView>().consents;
    const base = { purpose: 'essay_ai', requiredVersion: TEST_CONSENT_VERSION };
    expect(await read()).toEqual([{ ...base, granted: false, recorded: null }]);

    const accept = record({ purpose: 'essay_ai', version: TEST_CONSENT_VERSION, granted: true });
    expect((await app.inject(accept)).statusCode).toBe(202);
    expect((await app.inject(accept)).headers['idempotent-replayed']).toBe('true');
    expect(await read()).toEqual([{ ...base, granted: true, recorded: { version: TEST_CONSENT_VERSION, granted: true, at: expect.stringMatching(/Z$/) } }]);

    // Revogar vale mesmo a partir de um texto antigo.
    expect((await app.inject(record({ purpose: 'essay_ai', version: 'antiga', granted: false }))).statusCode).toBe(202);
    expect(await read()).toMatchObject([{ granted: false, recorded: { version: 'antiga', granted: false } }]);
    expect(store.state.consents.map((c) => [c.userId, c.granted])).toEqual([['user-1', true], ['user-1', false]]);
    expect(store.state.outbox).toEqual([]);
  });

  it('recusa aceite de outra versão, finalidade desconhecida e falta de token de acesso', async () => {
    const store = memoryStore();
    const app = await buildServer(deps({}, store));
    for (const payload of [
      { purpose: 'essay_ai', version: 'antiga', granted: true },
      { purpose: 'anuncios', version: TEST_CONSENT_VERSION, granted: true },
      { purpose: 'essay_ai', version: TEST_CONSENT_VERSION },
    ]) {
      expect((await app.inject(record(payload))).json<ApiError>().code).toBe('VALIDATION_FAILED');
    }
    expect((await app.inject({ url: '/v1/me/consents' })).statusCode).toBe(401);
    expect(store.state.consents).toEqual([]);
  });
});

describe('RegisterPushToken pela API', () => {
  const token = 'ExponentPushToken[abc-123_XYZ]';
  const register = (payload: unknown) => ({ commandId: randomUUID(), issuedAt: '2026-10-31T12:00:00.000Z', payload });
  const send = (payload: unknown) => ({ method: 'POST' as const, url: '/v1/commands/register-push-token', headers: auth, payload: register(payload) });

  it('responde 202 e grava o token para o usuário do token de acesso', async () => {
    const store = memoryStore();
    const app = await buildServer(deps({}, store));
    const res = await app.inject(send({ token, userId: 'user-2' }));

    expect(res.statusCode).toBe(202);
    expect([...store.state.pushTokens]).toEqual([[token, 'user-1']]);
  });

  it('recusa valor fora do formato do Expo sem devolver o valor', async () => {
    const store = memoryStore();
    const app = await buildServer(deps({}, store));
    for (const invalid of ['segredo', 'ExponentPushToken[]', 'ExponentPushToken[a b]', `ExponentPushToken[${'x'.repeat(300)}]`, 1, undefined]) {
      const res = await app.inject(send({ token: invalid }));
      expect(res.statusCode).toBe(400);
      expect(res.json<ApiError>()).toMatchObject({ code: 'VALIDATION_FAILED', details: { fields: ['payload.token'] } });
      expect(res.body).not.toContain('segredo');
    }
    expect(store.state.pushTokens.size).toBe(0);
  });

  it('exige token de acesso', async () => {
    const app = await buildServer(deps());
    const res = await app.inject({ ...send({ token }), headers: {} });
    expect(res.statusCode).toBe(401);
  });
});

describe('GetEntitlements', () => {
  it('devolve a visão do usuário autenticado', async () => {
    const app = await buildServer(deps());
    const res = await app.inject({ url: '/v1/me/entitlements', headers: auth });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ plan: 'FREE', essayQuota: null });
  });
});

describe('consultas de leitura', () => {
  const view = (essayId: string, userId: string, status: 'processing' | 'completed' | 'failed') => ({
    essayId,
    userId,
    status,
    themeId: '7f1c2f0e-6f0a-4b52-9a55-3f2d8f0f7a11',
    transcript: 'Texto lido da folha.',
    result: status === 'completed' ? exampleResult : null,
    failureCode: status === 'failed' ? ('AI_REJECTED' as const) : null,
    aggregateVersion: status === 'processing' ? 1 : 2,
    createdAt: new Date('2026-10-31T12:00:00Z'),
    asOf: new Date('2026-10-31T12:01:00Z'),
  });

  it('GetEssay devolve 404 antes da projeção e a redação do próprio dono depois', async () => {
    const store = memoryStore();
    const app = await buildServer(deps({}, store));
    const essayId = randomUUID();

    const before = await app.inject({ url: `/v1/essays/${essayId}`, headers: auth });
    expect(before.statusCode).toBe(404);

    store.state.essayView.set(essayId, view(essayId, 'user-1', 'completed'));
    const after = await app.inject({ url: `/v1/essays/${essayId}`, headers: auth });
    expect(after.statusCode).toBe(200);
    expect(after.json()).toEqual({
      essayId,
      status: 'completed',
      themeId: '7f1c2f0e-6f0a-4b52-9a55-3f2d8f0f7a11',
      transcript: 'Texto lido da folha.',
      result: exampleResult,
      failure: null,
      createdAt: '2026-10-31T12:00:00.000Z',
      asOf: '2026-10-31T12:01:00.000Z',
    });
  });

  it('um usuário não lê a redação de outro, mesmo trocando o essayId na rota', async () => {
    const store = memoryStore();
    const app = await buildServer(deps({}, store));
    const essayId = randomUUID();
    store.state.essayView.set(essayId, view(essayId, 'user-2', 'completed'));

    const res = await app.inject({ url: `/v1/essays/${essayId}`, headers: auth });
    expect(res.statusCode).toBe(404);
    expect(res.body).not.toContain('EXEMPLO de comentário');
  });

  it('GetEssay expõe só o código da falha e recusa id inválido', async () => {
    const store = memoryStore();
    const app = await buildServer(deps({}, store));
    const essayId = randomUUID();
    store.state.essayView.set(essayId, view(essayId, 'user-1', 'failed'));

    const failed = await app.inject({ url: `/v1/essays/${essayId}`, headers: auth });
    const invalid = await app.inject({ url: '/v1/essays/nao-e-uuid', headers: auth });
    expect(failed.json()).toMatchObject({ status: 'failed', transcript: null, result: null, failure: { code: 'AI_REJECTED' } });
    expect(invalid.statusCode).toBe(400);
  });

  it('GetEssayList pagina as redações do usuário da mais recente à mais antiga', async () => {
    const store = memoryStore();
    const app = await buildServer(deps({}, store));
    const statuses = ['completed', 'failed', 'processing'] as const;
    for (const [i, status] of statuses.entries()) {
      const essayId = randomUUID();
      const createdAt = new Date(`2026-10-0${i + 1}T12:00:00Z`);
      store.state.essayView.set(essayId, { ...view(essayId, 'user-1', status), createdAt, asOf: new Date(createdAt.getTime() + 1_000) });
    }

    const first = await app.inject({ url: '/v1/me/essays?limit=2', headers: auth });
    const firstBody = first.json<EssayListView>();
    expect(first.statusCode).toBe(200);
    expect(firstBody.items).toEqual([
      { essayId: expect.any(String), status: 'processing', failure: null, createdAt: '2026-10-03T12:00:00.000Z' },
      { essayId: expect.any(String), status: 'failed', failure: { code: 'AI_REJECTED' }, createdAt: '2026-10-02T12:00:00.000Z' },
    ]);
    expect(firstBody.asOf).toBe('2026-10-03T12:00:01.000Z');

    const second = await app.inject({ url: `/v1/me/essays?limit=2&before=${firstBody.nextBefore}`, headers: auth });
    expect(second.json()).toMatchObject({ items: [{ status: 'completed', createdAt: '2026-10-01T12:00:00.000Z' }], nextBefore: null });
    // O resultado da correção só sai por GetEssay.
    expect(second.body).not.toContain('EXEMPLO de comentário');
    expect(second.body).not.toContain('Texto lido');
  });

  it('GetEssayList não mostra redações de outro usuário e devolve a lista vazia com asOf', async () => {
    const store = memoryStore();
    const app = await buildServer(deps({}, store));
    const essayId = randomUUID();
    store.state.essayView.set(essayId, view(essayId, 'user-2', 'completed'));

    const res = await app.inject({ url: '/v1/me/essays', headers: auth });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ items: [], nextBefore: null, asOf: expect.stringMatching(/Z$/) });
  });

  it('GetEssayList recusa limite e cursor inválidos e exige token de acesso', async () => {
    const app = await buildServer(deps());
    for (const query of ['limit=0', 'limit=101', 'limit=abc', 'limit=1.5', 'before=ontem']) {
      const res = await app.inject({ url: `/v1/me/essays?${query}`, headers: auth });
      expect(res.statusCode).toBe(400);
      expect(res.json<ApiError>().code).toBe('VALIDATION_FAILED');
    }
    expect((await app.inject({ url: '/v1/me/essays' })).statusCode).toBe(401);
  });

  it('GetPerformanceSummary responde zerado sem dados e exige token de acesso', async () => {
    const app = await buildServer(deps());
    const res = await app.inject({ url: '/v1/me/performance', headers: auth });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ questions: { total: { answered: 0, correct: 0 }, strongestSubject: null }, reviewDueCount: 0 });
    expect((await app.inject({ url: '/v1/me/performance' })).statusCode).toBe(401);
  });

  it('pagina o histórico de simulados pelo cursor before', async () => {
    const store = memoryStore();
    const app = await buildServer(deps({}, store));
    for (const day of [1, 2, 3]) {
      const mockExamId = randomUUID();
      store.state.mockExamView.set(mockExamId, {
        mockExamId,
        userId: 'user-1',
        status: 'processing',
        result: null,
        aggregateVersion: 1,
        createdAt: new Date(`2026-10-0${day}T12:00:00Z`),
        asOf: new Date(`2026-10-0${day}T12:00:01Z`),
      });
    }

    const first = await app.inject({ url: '/v1/me/mock-exams?limit=2', headers: auth });
    const firstBody = first.json<{ items: { createdAt: string }[]; nextBefore: string; asOf: string }>();
    expect(firstBody.items.map((i) => i.createdAt)).toEqual(['2026-10-03T12:00:00.000Z', '2026-10-02T12:00:00.000Z']);
    expect(firstBody.asOf).toBe('2026-10-03T12:00:01.000Z');

    const second = await app.inject({ url: `/v1/me/mock-exams?limit=2&before=${firstBody.nextBefore}`, headers: auth });
    expect(second.json()).toMatchObject({ items: [{ createdAt: '2026-10-01T12:00:00.000Z' }], nextBefore: null });

    const invalid = await app.inject({ url: '/v1/me/mock-exams?limit=500', headers: auth });
    expect(invalid.statusCode).toBe(400);
  });
});

describe('relatos de problemas', () => {
  const questionId = randomUUID();
  const context = { screen: 'practice', contentRevision: 7, appVersion: '1.2.0', platform: 'android', osVersion: '16' };
  const aboutQuestion = { reason: 'answer_key', message: null, question: { questionId, answerKeyVersion: 1, selectedOption: 'B' }, context };
  const general = { reason: 'other', message: 'EXEMPLO de relato', question: null, context: { ...context, screen: 'settings' } };

  const send = (app: FastifyInstance, payload: unknown, commandId = randomUUID()) =>
    app.inject({ method: 'POST', url: '/v1/commands/submit-feedback', headers: auth, payload: { commandId, issuedAt: '2026-12-28T12:00:00.000Z', payload } });

  it('aceita o relato de uma questão que o servidor não conhece e o relato geral, uma vez por commandId', async () => {
    const store = memoryStore();
    const app = await buildServer(deps({}, store));
    const commandId = randomUUID();

    expect((await send(app, aboutQuestion, commandId)).statusCode).toBe(202);
    expect((await send(app, aboutQuestion, commandId)).headers['idempotent-replayed']).toBe('true');
    expect((await send(app, { ...general, message: '  EXEMPLO de relato ' })).statusCode).toBe(202);

    const [first, second, ...rest] = [...store.state.feedback.values()];
    expect(first).toMatchObject({ id: commandId, userId: 'user-1', ...aboutQuestion, createdAt: new Date('2026-12-28T12:00:00Z') });
    expect(second).toMatchObject(general);
    expect(rest).toEqual([]);
    expect(store.state.outbox).toEqual([]);
  });

  it.each([
    ['"outro" sem texto', { ...general, message: null }],
    ['"outro" só com espaços', { ...general, message: '   ' }],
    ['texto com 501 caracteres', { ...general, message: 'a'.repeat(501) }],
    ['texto que o banco não guarda', { ...general, message: 'a\0b' }],
    ['versão do app que o banco não guarda', { ...general, context: { ...context, appVersion: '1.2\u00000' } }],
    ['relato geral com outro motivo', { ...aboutQuestion, question: null }],
  ])('recusa %s', async (_, payload) => {
    const app = await buildServer(deps());
    const res = await send(app, payload);
    expect(res.statusCode).toBe(400);
    expect(res.json<ApiError>().code).toBe('VALIDATION_FAILED');
  });

  it('informa o limite diário e volta a aceitar quando abre vaga', async () => {
    const store = memoryStore();
    const app = await buildServer(deps({}, store));
    for (let i = 0; i < 20; i += 1) expect((await send(app, general)).statusCode).toBe(202);

    const refused = await send(app, general);
    expect(refused.statusCode).toBe(429);
    expect(refused.json<ApiError>()).toMatchObject({ code: 'RATE_LIMITED', details: { dailyLimit: 20 } });

    const [oldest] = store.state.feedback.values();
    if (oldest) oldest.receivedAt = new Date(Date.now() - 25 * 60 * 60_000);
    expect((await send(app, general)).statusCode).toBe(202);
  });

  describe('consulta da equipe', () => {
    const lines: string[] = [];
    const getFeedback = vi.fn(async () => ({ items: [], nextAfter: null, asOf: '2026-12-28T12:00:00.000Z' }));
    const team = { verifyKey: (key: string) => (key === 'chave-da-equipe' ? 'ana' : null), getFeedback };
    const logger = pino({ level: 'info' }, { write: (line: string) => lines.push(line) });
    const read = (app: FastifyInstance, authorization?: string, query = '') => app.inject({ url: `/v1/team/feedback${query}`, headers: authorization ? { authorization } : {} });

    it('não existe sem chave configurada', async () => {
      const app = await buildServer(deps());
      expect((await read(app, 'Bearer chave-da-equipe')).statusCode).toBe(404);
    });

    it('recusa o token do aluno, a chave errada e a falta de cabeçalho', async () => {
      const app = await buildServer(deps({ team }));
      const statuses = await Promise.all([read(app, 'Bearer valid'), read(app, 'Bearer outra'), read(app)]);
      expect(statuses.map((r) => r.statusCode)).toEqual([401, 401, 401]);
      expect(getFeedback).not.toHaveBeenCalled();
    });

    it('a chave da equipe não vale nas rotas do aluno', async () => {
      const app = await buildServer(deps({ team }));
      expect((await app.inject({ url: '/v1/me/entitlements', headers: { authorization: 'Bearer chave-da-equipe' } })).statusCode).toBe(401);
    });

    it('repassa os filtros e registra quem consultou, sem a chave', async () => {
      const app = await buildServer(deps({ team, logger }));
      const res = await read(app, 'Bearer chave-da-equipe', `?reason=text&questionId=${questionId}&since=2026-12-01T00:00:00Z&limit=10`);

      expect(res.statusCode).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(getFeedback).toHaveBeenLastCalledWith({ reason: 'text', questionId, since: '2026-12-01T00:00:00Z', limit: 10 });
      expect(lines.map((line) => JSON.parse(line))).toContainEqual(expect.objectContaining({ teamKey: 'ana', filters: expect.objectContaining({ reason: 'text' }) }));
      expect(lines.join()).not.toContain('chave-da-equipe');
    });

    it('o texto do relato não vai para o log, nem quando o envio falha', async () => {
      lines.length = 0;
      const broken = async () => {
        throw new Error('banco fora do ar');
      };
      const app = await buildServer(deps({ logger, commands: { ...deps().commands, submitFeedback: broken } }));
      expect((await send(app, general)).statusCode).toBe(500);
      expect(lines.join()).toContain('banco fora do ar');
      expect(lines.join()).not.toContain('EXEMPLO de relato');
    });

    it.each([
      '?reason=qualquer',
      '?limit=201',
      '?after=x',
      `?after=1798460160628_${'-'.repeat(36)}`,
      '?questionId=1',
      '?since=ontem',
      '?since=0000-01-01T00:00:00Z',
      '?until=9999-12-31T23:59:59-23:59',
    ])('recusa o filtro %s', async (query) => {
      const app = await buildServer(deps({ team }));
      expect((await read(app, 'Bearer chave-da-equipe', query)).statusCode).toBe(400);
    });
  });
});

describe('página web de exclusão de conta', () => {
  const origin = 'https://exclusao.exemplo.com';
  const preflight = (app: FastifyInstance, url: string, from = origin) =>
    app.inject({ method: 'OPTIONS', url, headers: { origin: from, 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' } });

  it('sem configuração, nenhuma resposta libera o navegador', async () => {
    const app = await buildServer(deps());
    const login = await app.inject({ method: 'POST', url: '/v1/auth/login', headers: { origin }, payload: { provider: 'google', idToken: 'x' } });
    expect(login.statusCode).toBe(200);
    expect(login.headers['access-control-allow-origin']).toBeUndefined();
    expect((await preflight(app, '/v1/auth/login')).statusCode).toBe(404);
  });

  it('libera só o login e o pedido de exclusão, e só para a origem dela', async () => {
    const app = await buildServer(deps({ webOrigin: origin }));
    for (const url of ['/v1/auth/login', '/v1/commands/request-account-deletion']) {
      const allowed = await preflight(app, url);
      expect(allowed.statusCode).toBe(204);
      expect(allowed.headers).toMatchObject({
        vary: 'Origin',
        'access-control-allow-origin': origin,
        'access-control-allow-methods': 'POST',
        'access-control-allow-headers': 'authorization, content-type',
      });
      const other = await preflight(app, url, 'https://outro.exemplo.com');
      expect(other.headers['access-control-allow-origin']).toBeUndefined();
      expect(other.headers['access-control-allow-headers']).toBeUndefined();
    }
    const essays = await app.inject({ url: '/v1/me/essays', headers: { ...auth, origin } });
    expect(essays.statusCode).toBe(200);
    expect(essays.headers['access-control-allow-origin']).toBeUndefined();
    expect((await preflight(app, '/v1/commands/submit-essay')).statusCode).toBe(404);
  });

  it('a página consegue ler também a recusa', async () => {
    const app = await buildServer(deps({ webOrigin: origin }));
    const res = await app.inject({ method: 'POST', url: '/v1/commands/request-account-deletion', headers: { origin }, payload: {} });
    expect(res.statusCode).toBe(401);
    expect(res.headers['access-control-allow-origin']).toBe(origin);
    expect(res.json<ApiError>().code).toBe('UNAUTHENTICATED');
  });
});

describe('assinatura', () => {
  const userId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
  const otherId = '0b6f9a52-6d0f-4c51-9c8e-3f1f6a5b7c11';
  const header = { authorization: 'segredo do aviso' };

  const setup = async () => {
    const store = memoryStore();
    const receiveNotice = makeReceiveBillingNoticeHandler({ uow: store.uow, now: () => new Date(), newId: randomUUID });
    const billing = { isAuthorized: (value: string) => value === header.authorization, receiveNotice };
    const app = await buildServer(deps({ billing }, store));
    const notify = (event: Record<string, unknown>, headers: Record<string, string> = header) =>
      app.inject({ method: 'POST', url: '/v1/webhooks/billing', headers, payload: { api_version: '1.0', event: { id: 'aviso-1', type: 'RENEWAL', ...event } } });
    const requested = () => store.state.outbox.map((r) => r.message.aggregateId);
    return { store, app, notify, requested };
  };

  it('sem credencial configurada, a rota dos avisos não existe', async () => {
    const app = await buildServer(deps());
    expect((await app.inject({ method: 'POST', url: '/v1/webhooks/billing', headers: header, payload: {} })).statusCode).toBe(404);
  });

  it('recusa o aviso sem o cabeçalho certo, inclusive com o token do aluno, e não grava nada', async () => {
    const { store, notify } = await setup();
    const refused = await Promise.all([notify({ app_user_id: userId }, {}), notify({ app_user_id: userId }, auth), notify({ app_user_id: userId }, { authorization: 'outro' })]);
    expect(refused.map((r) => r.statusCode)).toEqual([401, 401, 401]);
    expect(store.state.outbox).toHaveLength(0);
    expect(store.state.processed.size).toBe(0);
  });

  it('o aviso repetido responde 200 e pede uma só leitura', async () => {
    const { store, notify } = await setup();
    expect((await notify({ app_user_id: userId })).statusCode).toBe(200);
    expect((await notify({ app_user_id: userId })).statusCode).toBe(200);

    expect(store.state.outbox).toHaveLength(1);
    expect(store.state.outbox[0]?.message).toMatchObject({ type: 'SubscriptionSyncRequested', aggregateId: userId, payload: { userId } });
    await notify({ id: 'aviso-2', app_user_id: userId });
    expect(store.state.outbox).toHaveLength(2);
  });

  it('numa transferência, relê as duas contas; identificadores anônimos ficam de fora', async () => {
    const { notify, requested } = await setup();
    await notify({ type: 'TRANSFER', transferred_from: ['$RCAnonymousID:abc', userId.toUpperCase()], transferred_to: [otherId, userId] });
    expect(requested()).toEqual([userId, otherId]);
  });

  it('o aviso de teste e o de uma conta em exclusão respondem 200 sem pedir leitura', async () => {
    const { store, notify, requested } = await setup();
    await store.uow.run(async (tx) => {
      await tx.accounts.startDeletion(userId);
      await tx.accountDeletions.open({ userId, requestedAt: new Date(), revocation: null });
    });
    expect((await notify({ app_user_id: userId, aliases: [userId] })).statusCode).toBe(200);
    expect((await notify({ id: 'teste', type: 'TEST', app_user_id: 'qualquer' })).statusCode).toBe(200);
    expect(requested()).toEqual([]);
  });

  it('recusa um aviso sem identificador', async () => {
    const { notify } = await setup();
    expect((await notify({ id: undefined })).statusCode).toBe(400);
  });

  it('o aluno pede a leitura da própria conta, até 10 vezes por hora', async () => {
    const { store, app, requested } = await setup();
    const refresh = (commandId: string = randomUUID()) =>
      app.inject({ method: 'POST', url: '/v1/commands/refresh-entitlements', headers: auth, payload: { commandId, issuedAt: new Date().toISOString(), payload: {} } });
    const first = randomUUID();
    expect((await refresh(first)).statusCode).toBe(202);
    for (let i = 0; i < 9; i += 1) expect((await refresh()).statusCode).toBe(202);

    const refused = await refresh();
    expect(refused.statusCode).toBe(429);
    expect(refused.json<ApiError>().code).toBe('RATE_LIMITED');
    expect((await refresh(first)).headers['idempotent-replayed']).toBe('true');
    expect(requested()).toEqual(Array(10).fill('user-1'));

    for (const command of store.state.commandLog.values()) command.receivedAt = new Date(Date.now() - 61 * 60_000);
    expect((await refresh()).statusCode).toBe(202);
  });
});
