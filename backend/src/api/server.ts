import { randomUUID } from 'node:crypto';

import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from 'fastify';

import type { makeCreateEssayUploadHandler } from '../application/commands/create-essay-upload.handler.ts';
import type { makeRecordConsentHandler } from '../application/commands/record-consent.handler.ts';
import type { makeRefreshEntitlementsHandler } from '../application/commands/refresh-entitlements.handler.ts';
import type { makeRegisterPushTokenHandler } from '../application/commands/register-push-token.handler.ts';
import type { makeRequestAccountDeletionHandler } from '../application/commands/request-account-deletion.handler.ts';
import type { makeSubmitEssayHandler } from '../application/commands/submit-essay.handler.ts';
import type { makeSubmitFeedbackHandler } from '../application/commands/submit-feedback.handler.ts';
import { Unauthenticated } from '../application/errors.ts';
import type { makeGetConsentsHandler } from '../application/queries/get-consents.handler.ts';
import type { makeGetEntitlementsHandler } from '../application/queries/get-entitlements.handler.ts';
import type { makeGetEssayHandler } from '../application/queries/get-essay.handler.ts';
import type { makeGetEssayListHandler } from '../application/queries/get-essay-list.handler.ts';
import type { makeGetMockExamHistoryHandler } from '../application/queries/get-mock-exam-history.handler.ts';
import type { makeGetMockExamResultHandler } from '../application/queries/get-mock-exam-result.handler.ts';
import { registerErrorHandler } from './errors.ts';
import { type AuthHandlers, registerAuthRoutes } from './routes/auth.routes.ts';
import { type BillingWebhook, registerBillingWebhook } from './routes/billing-webhook.routes.ts';
import { registerAccountCommands } from './routes/commands/account.commands.ts';
import { registerBillingCommands } from './routes/commands/billing.commands.ts';
import { registerConsentCommands } from './routes/commands/consent.commands.ts';
import { registerEssayCommands } from './routes/commands/essay.commands.ts';
import { registerFeedbackCommands } from './routes/commands/feedback.commands.ts';
import { registerPushTokenCommands } from './routes/commands/push-token.commands.ts';
import { registerStudyCommands, type StudyCommandHandlers } from './routes/commands/study.commands.ts';
import { type EssayUploadLimits, registerEssayUploadRoutes } from './routes/essay-uploads.routes.ts';
import { registerHealthRoutes } from './routes/health.routes.ts';
import { type ContentQueryHandlers, registerContentRoutes } from './routes/queries/content.routes.ts';
import { registerConsentRoutes } from './routes/queries/consents.routes.ts';
import { registerEntitlementsRoutes } from './routes/queries/entitlements.routes.ts';
import { registerEssayRoutes } from './routes/queries/essays.routes.ts';
import { registerMockExamRoutes } from './routes/queries/mock-exams.routes.ts';
import { type PerformanceQueryHandlers, registerPerformanceRoutes } from './routes/queries/performance.routes.ts';
import { registerStudyRoutes, type StudyQueryHandlers } from './routes/queries/study.routes.ts';
import { registerTeamFeedbackRoutes, type TeamAccess } from './routes/queries/team-feedback.routes.ts';
import { registerWebAccess } from './web-access.ts';

declare module 'fastify' {
  interface FastifyRequest {
    /** Dono da requisição, vindo só do token de acesso; nunca do corpo. */
    userId: string;
    /** commandId nas rotas de comando; id da requisição nas demais. */
    correlationId: string;
  }
}

export type ApiDeps = {
  logger: FastifyBaseLogger;
  bodyLimitBytes: number;
  essayLimits: EssayUploadLimits;
  /** SHA da versão em execução, devolvido no /readyz. */
  version?: string | null;
  verifyAccessToken: (token: string) => Promise<string | null>;
  ready: () => Promise<boolean>;
  /** Recebe a latência de cada resposta; a composição a liga às métricas. */
  observeRequest?: (sample: { method: string; route: string; status: number; seconds: number }) => void;
  auth: AuthHandlers;
  createEssayUpload: ReturnType<typeof makeCreateEssayUploadHandler>;
  commands: StudyCommandHandlers & {
    submitEssay: ReturnType<typeof makeSubmitEssayHandler>;
    registerPushToken: ReturnType<typeof makeRegisterPushTokenHandler>;
    recordConsent: ReturnType<typeof makeRecordConsentHandler>;
    submitFeedback: ReturnType<typeof makeSubmitFeedbackHandler>;
    refreshEntitlements: ReturnType<typeof makeRefreshEntitlementsHandler>;
    requestAccountDeletion: ReturnType<typeof makeRequestAccountDeletionHandler>;
  };
  queries: StudyQueryHandlers & ContentQueryHandlers & PerformanceQueryHandlers & {
    getConsents: ReturnType<typeof makeGetConsentsHandler>;
    getEntitlements: ReturnType<typeof makeGetEntitlementsHandler>;
    getEssay: ReturnType<typeof makeGetEssayHandler>;
    getEssayList: ReturnType<typeof makeGetEssayListHandler>;
    getMockExamHistory: ReturnType<typeof makeGetMockExamHistoryHandler>;
    getMockExamResult: ReturnType<typeof makeGetMockExamResultHandler>;
  };
  /** Origem da página web de exclusão de conta. Sem ela, nenhum navegador alcança a API. */
  webOrigin?: string;
  /** Consultas da equipe. Sem chave configurada, a rota não existe. */
  team?: TeamAccess;
  /** Avisos do provedor de assinaturas. Sem a credencial configurada, a rota não existe. */
  billing?: BillingWebhook;
};

export async function buildServer(deps: ApiDeps): Promise<FastifyInstance> {
  const app = Fastify({
    loggerInstance: deps.logger,
    // A API só é alcançável pela rede interna do Compose, atrás do Caddy: confia apenas em
    // endereços privados, de onde vem o X-Forwarded-For escrito pelo proxy.
    trustProxy: 'loopback,uniquelocal',
    bodyLimit: deps.bodyLimitBytes,
    requestTimeout: 30_000,
    genReqId: () => randomUUID(),
  });

  app.decorateRequest('userId', '');
  app.decorateRequest('correlationId', '');
  app.addHook('onRequest', async (request) => {
    request.correlationId = request.id;
  });
  const observe = deps.observeRequest;
  if (observe) {
    app.addHook('onResponse', async (request, reply) => {
      // A rota do molde (/v1/essays/:essayId), nunca a URL real, para não multiplicar séries.
      observe({ method: request.method, route: request.routeOptions.url ?? 'desconhecida', status: reply.statusCode, seconds: reply.elapsedTime / 1000 });
    });
  }
  registerErrorHandler(app);

  // O app nativo não precisa de CORS: só a página de exclusão de conta, se configurada (§12.4 do guia).
  if (deps.webOrigin) registerWebAccess(app, deps.webOrigin);
  await app.register(helmet);
  // Memória local em vez do Redis: a API continua aceitando comandos com o Redis fora do ar.
  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: '1 minute',
    hook: 'preHandler',
    keyGenerator: (request) => request.userId || request.ip,
  });

  registerHealthRoutes(app, deps.ready, deps.version ?? null);

  await app.register(async (scope) => registerAuthRoutes(scope, deps.auth), { prefix: '/v1/auth' });

  const { team, billing } = deps;
  if (team) await app.register(async (scope) => registerTeamFeedbackRoutes(scope, team), { prefix: '/v1/team' });
  if (billing) await app.register(async (scope) => registerBillingWebhook(scope, billing), { prefix: '/v1/webhooks' });

  await app.register(
    async (scope) => {
      scope.addHook('onRequest', async (request) => {
        const header = request.headers.authorization;
        const userId = header?.startsWith('Bearer ') ? await deps.verifyAccessToken(header.slice(7)) : null;
        if (!userId) throw new Unauthenticated();
        request.userId = userId;
      });
      registerStudyCommands(scope, deps.commands);
      registerEssayCommands(scope, deps.commands.submitEssay, deps.essayLimits.maxPages);
      registerEssayUploadRoutes(scope, deps.createEssayUpload, deps.essayLimits);
      registerPushTokenCommands(scope, deps.commands.registerPushToken);
      registerConsentCommands(scope, deps.commands.recordConsent);
      registerFeedbackCommands(scope, deps.commands.submitFeedback);
      registerBillingCommands(scope, deps.commands.refreshEntitlements);
      registerAccountCommands(scope, deps.commands.requestAccountDeletion);
      registerConsentRoutes(scope, deps.queries.getConsents);
      registerEntitlementsRoutes(scope, deps.queries.getEntitlements);
      registerEssayRoutes(scope, deps.queries);
      registerPerformanceRoutes(scope, deps.queries);
      registerMockExamRoutes(scope, deps.queries);
      registerStudyRoutes(scope, deps.queries);
      registerContentRoutes(scope, deps.queries);
    },
    { prefix: '/v1' },
  );

  return app;
}
