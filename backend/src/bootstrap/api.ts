import { randomUUID } from 'node:crypto';

import { sql } from 'drizzle-orm';

import { buildServer } from '../api/server.ts';
import { makeLoginHandler } from '../application/auth/login.handler.ts';
import { makeLogoutHandler } from '../application/auth/logout.handler.ts';
import { makeRefreshHandler } from '../application/auth/refresh.handler.ts';
import { makeReceiveBillingNoticeHandler } from '../application/billing/receive-billing-notice.handler.ts';
import { makeAnswerQuestionHandler } from '../application/commands/answer-question.handler.ts';
import { makeCreateEssayUploadHandler } from '../application/commands/create-essay-upload.handler.ts';
import { makeCompleteMockExamHandler } from '../application/commands/complete-mock-exam.handler.ts';
import { makeRecordRoutineProgressHandler } from '../application/commands/record-routine-progress.handler.ts';
import { makeRecordConsentHandler } from '../application/commands/record-consent.handler.ts';
import { makeRefreshEntitlementsHandler } from '../application/commands/refresh-entitlements.handler.ts';
import { makeRegisterPushTokenHandler } from '../application/commands/register-push-token.handler.ts';
import { makeRequestAccountDeletionHandler } from '../application/commands/request-account-deletion.handler.ts';
import { makeSaveStudyScheduleHandler } from '../application/commands/save-study-schedule.handler.ts';
import { makeSubmitEssayHandler } from '../application/commands/submit-essay.handler.ts';
import { makeSubmitFeedbackHandler } from '../application/commands/submit-feedback.handler.ts';
import { makeUpdateStudyProfileHandler } from '../application/commands/update-study-profile.handler.ts';
import { CONSENT_VERSIONS } from '../application/consent-versions.ts';
import { EssayQuotaExceeded, PremiumRequired } from '../application/errors.ts';
import { makeGetContentAssetHandler } from '../application/queries/get-content-asset.handler.ts';
import { makeGetContentChangesHandler } from '../application/queries/get-content-changes.handler.ts';
import { makeGetConsentsHandler } from '../application/queries/get-consents.handler.ts';
import { makeGetEntitlementsHandler } from '../application/queries/get-entitlements.handler.ts';
import { makeGetEssayThemeListHandler } from '../application/queries/get-essay-theme-list.handler.ts';
import { makeGetEssayThemeHandler } from '../application/queries/get-essay-theme.handler.ts';
import { makeGetEssayHandler } from '../application/queries/get-essay.handler.ts';
import { makeGetEssayListHandler } from '../application/queries/get-essay-list.handler.ts';
import { makeGetExamPaperListHandler } from '../application/queries/get-exam-paper-list.handler.ts';
import { makeGetExamPaperQuestionsHandler } from '../application/queries/get-exam-paper-questions.handler.ts';
import { makeGetFocusSummaryHandler } from '../application/queries/get-focus-summary.handler.ts';
import { makeGetMockExamHistoryHandler } from '../application/queries/get-mock-exam-history.handler.ts';
import { makeGetMockExamResultHandler } from '../application/queries/get-mock-exam-result.handler.ts';
import { makeGetPerformanceSummaryHandler } from '../application/queries/get-performance-summary.handler.ts';
import { makeGetPracticeQuestionsHandler } from '../application/queries/get-practice-questions.handler.ts';
import { makeGetQuestionProgressHandler } from '../application/queries/get-question-progress.handler.ts';
import { makeGetStudyProfileHandler } from '../application/queries/get-study-profile.handler.ts';
import { makeGetStudyScheduleHandler } from '../application/queries/get-study-schedule.handler.ts';
import { makeGetStudyStreakHandler } from '../application/queries/get-study-streak.handler.ts';
import { makeGetTeamFeedbackHandler } from '../application/queries/get-team-feedback.handler.ts';
import { makeGetTopicListHandler } from '../application/queries/get-topic-list.handler.ts';
import { localDay } from '../domain/study/local-day.ts';
import { studyStreak } from '../domain/study/study-streak.ts';
import { jwtAccessTokens } from '../infrastructure/auth/jwt.access-token.adapter.ts';
import { oidcIdentityProvider } from '../infrastructure/auth/oidc.identity-provider.adapter.ts';
import { createLogger } from '../infrastructure/observability/logger.ts';
import { createMetrics, startMetricsServer } from '../infrastructure/observability/metrics.ts';
import { contentChangesStore } from '../infrastructure/persistence/content-changes.repository.ts';
import { contentReadStore } from '../infrastructure/persistence/content-read-models.repository.ts';
import { consentRepository } from '../infrastructure/persistence/consent.repository.ts';
import { createDatabase } from '../infrastructure/persistence/database.ts';
import { entitlementRepository } from '../infrastructure/persistence/entitlement.repository.ts';
import { feedbackReader } from '../infrastructure/persistence/feedback.repository.ts';
import { performanceReadStore } from '../infrastructure/persistence/performance.repository.ts';
import { questionProgressReadStore } from '../infrastructure/persistence/question-progress.repository.ts';
import { readStore } from '../infrastructure/persistence/read-models.repository.ts';
import { subscriptionRepository } from '../infrastructure/persistence/subscription.repository.ts';
import { studyDayReadStore } from '../infrastructure/persistence/study-day.repository.ts';
import { studyReadStore } from '../infrastructure/persistence/study-read-models.repository.ts';
import { drizzleUnitOfWork } from '../infrastructure/persistence/unit-of-work.ts';
import { createProducerConnection } from '../infrastructure/queue/connections.ts';
import { appleRevocationFromEnv } from './apple.ts';
import { webhookAuthorizationFromEnv } from './billing.ts';
import { intEnv, optionalEnv, originEnv, requireEnv } from './env.ts';
import { onShutdown } from './shutdown.ts';
import { cachedContentImagesFromEnv, essayImagesFromEnv, storageClientFromEnv } from './storage.ts';
import { teamKeysFromEnv } from './team-keys.ts';

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
// O envio do app vai direto ao armazenamento: por aqui só passam comandos e pedidos em JSON.
const BODY_LIMIT_BYTES = 64 * 1024;
// Tempo para o app enviar uma página com a autorização recebida; vencida, ele pede outra.
const ESSAY_UPLOAD_TTL_MS = 10 * 60 * 1000;

const logger = createLogger('api', optionalEnv('LOG_LEVEL'));
const metrics = createMetrics('api');
const db = createDatabase(requireEnv('DATABASE_URL'));
// A API não publica na fila (isso é do relay); o Redis só entra na verificação de prontidão.
const redis = createProducerConnection(requireEnv('REDIS_URL'), logger);
const uow = drizzleUnitOfWork(db);
const reads = readStore(db);
const studyReads = studyReadStore(db);
const contentReads = contentReadStore(db);
const now = () => new Date();

const monthlyLimit = intEnv('ESSAY_MONTHLY_LIMIT', 5);
const essayRules = {
  monthlyLimit,
  dailyLimit: intEnv('ESSAY_DAILY_SUBMISSIONS', 10),
  monthlyFailedLimit: intEnv('ESSAY_MONTHLY_FAILED_LIMIT', 10),
  consentVersion: CONSENT_VERSIONS.essay_ai,
};
const maxImageBytes = intEnv('ESSAY_IMAGE_MAX_BYTES', 8 * 1024 * 1024);
const storageClient = storageClientFromEnv();
const images = essayImagesFromEnv(storageClient, logger);
const accessTokens = jwtAccessTokens({
  secret: requireEnv('JWT_SECRET'),
  issuer: requireEnv('JWT_ISSUER'),
  audience: requireEnv('JWT_AUDIENCE'),
  ttlSeconds: ACCESS_TOKEN_TTL_SECONDS,
});
const identity = oidcIdentityProvider({
  googleClientIds: requireEnv('GOOGLE_CLIENT_IDS').split(',').map((id) => id.trim()).filter(Boolean),
  // O login web da Apple usa outro identificador, o Services ID da página de exclusão de conta.
  appleClientIds: [requireEnv('APPLE_CLIENT_ID'), optionalEnv('APPLE_WEB_CLIENT_ID')].filter((id) => id !== undefined),
});

const commandDeps = { uow, now, newId: randomUUID };
const authDeps = { uow, accessTokens, now, refreshTtlMs: REFRESH_TOKEN_TTL_MS };
const submitEssay = makeSubmitEssayHandler({ ...commandDeps, images, rules: essayRules, maxImageBytes });
const verifyTeamKey = teamKeysFromEnv();
const isBillingAuthorized = webhookAuthorizationFromEnv();

const app = await buildServer({
  logger,
  bodyLimitBytes: BODY_LIMIT_BYTES,
  essayLimits: { maxPages: intEnv('ESSAY_MAX_PAGES', 4), maxImageBytes },
  // Versão publicada no /readyz, para a promoção confirmar o que está no ar.
  version: optionalEnv('GIT_SHA') ?? null,
  verifyAccessToken: (token) => accessTokens.verify(token),
  ready: async () => {
    await db.execute(sql`select 1`);
    return (await redis.ping()) === 'PONG';
  },
  observeRequest: ({ method, route, status, seconds }) => metrics.httpDuration.observe({ method, route, status }, seconds),
  auth: {
    login: makeLoginHandler({ ...authDeps, identity, newId: randomUUID }),
    refresh: makeRefreshHandler(authDeps),
    logout: makeLogoutHandler({ uow, now }),
  },
  webOrigin: originEnv('ACCOUNT_DELETION_WEB_ORIGIN'),
  team: verifyTeamKey ? { verifyKey: verifyTeamKey, getFeedback: makeGetTeamFeedbackHandler({ feedback: feedbackReader(db), now }) } : undefined,
  billing: isBillingAuthorized ? { isAuthorized: isBillingAuthorized, receiveNotice: makeReceiveBillingNoticeHandler(commandDeps) } : undefined,
  createEssayUpload: makeCreateEssayUploadHandler({ uow, images, now, rules: essayRules, ttlMs: ESSAY_UPLOAD_TTL_MS }),
  commands: {
    answerQuestion: makeAnswerQuestionHandler(commandDeps),
    recordRoutineProgress: makeRecordRoutineProgressHandler(commandDeps),
    completeMockExam: makeCompleteMockExamHandler(commandDeps),
    updateStudyProfile: makeUpdateStudyProfileHandler(commandDeps),
    saveStudySchedule: makeSaveStudyScheduleHandler(commandDeps),
    registerPushToken: makeRegisterPushTokenHandler(commandDeps),
    refreshEntitlements: makeRefreshEntitlementsHandler(commandDeps),
    requestAccountDeletion: makeRequestAccountDeletionHandler({ ...commandDeps, logger, revocation: appleRevocationFromEnv(now) }),
    recordConsent: makeRecordConsentHandler({ uow, now, versions: CONSENT_VERSIONS }),
    submitFeedback: makeSubmitFeedbackHandler({ uow, now }),
    submitEssay: async (userId, cmd) => {
      try {
        return await submitEssay(userId, cmd);
      } catch (err) {
        if (err instanceof PremiumRequired) metrics.quotaRejections.inc({ reason: 'premium_required' });
        if (err instanceof EssayQuotaExceeded) metrics.quotaRejections.inc({ reason: 'quota_exceeded' });
        throw err;
      }
    },
  },
  queries: {
    getConsents: makeGetConsentsHandler({ consents: consentRepository(db), now, versions: CONSENT_VERSIONS }),
    getEntitlements: makeGetEntitlementsHandler({ entitlements: entitlementRepository(db), subscriptions: subscriptionRepository(db), now, monthlyLimit }),
    getEssay: makeGetEssayHandler({ reads }),
    getEssayList: makeGetEssayListHandler({ reads, now }),
    getPerformanceSummary: makeGetPerformanceSummaryHandler({ reads: performanceReadStore(db), now, dayOf: localDay }),
    getQuestionProgress: makeGetQuestionProgressHandler({ reads: questionProgressReadStore(db), now }),
    getMockExamHistory: makeGetMockExamHistoryHandler({ reads, now }),
    getMockExamResult: makeGetMockExamResultHandler({ reads }),
    getStudyProfile: makeGetStudyProfileHandler({ reads: studyReads, now }),
    getStudySchedule: makeGetStudyScheduleHandler({ reads: studyReads, now }),
    getFocusSummary: makeGetFocusSummaryHandler({ reads: studyReads, now, dayOf: localDay }),
    getStudyStreak: makeGetStudyStreakHandler({ reads: studyDayReadStore(db), now, dayOf: localDay, streakOf: studyStreak }),
    getEssayThemeList: makeGetEssayThemeListHandler({ reads: contentReads, now }),
    getEssayTheme: makeGetEssayThemeHandler({ reads: contentReads }),
    getExamPaperList: makeGetExamPaperListHandler({ reads: contentReads, now }),
    getExamPaperQuestions: makeGetExamPaperQuestionsHandler({ reads: contentReads }),
    getPracticeQuestions: makeGetPracticeQuestionsHandler({ reads: contentReads, now }),
    getContentChanges: makeGetContentChangesHandler({ reads: contentChangesStore(db) }),
    getContentAsset: makeGetContentAssetHandler({ reads: contentReads, images: cachedContentImagesFromEnv(storageClient, logger) }),
    getTopicList: makeGetTopicListHandler({ reads: contentReads, now }),
  },
});

// Dentro da rede do Compose; a única porta pública é a do proxy (guia de DevOps).
await app.listen({ host: '0.0.0.0', port: intEnv('PORT', 3000) });
const metricsServer = startMetricsServer(intEnv('METRICS_PORT', 9464), () => metrics.registry.metrics(), metrics.registry.contentType);

onShutdown(logger, async () => {
  await app.close();
  metricsServer.close();
  await Promise.all([db.$client.end(), redis.quit()]);
});
