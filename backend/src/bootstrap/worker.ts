import { randomUUID } from 'node:crypto';

import { makeSyncSubscriptionHandler } from '../application/billing/sync-subscription.handler.ts';
import { type AiOutput, type AiPort, PermanentAiError } from '../application/ports/ai.port.ts';
import type { PushPort } from '../application/ports/push.port.ts';
import type { QueueName } from '../application/ports/queue.port.ts';
import { openAiAdapter } from '../infrastructure/ai/openai.ai.adapter.ts';
import { essayCorrectionPrompts } from '../infrastructure/ai/prompts/essay-correction.prompt.ts';
import { essayTranscriptionPrompts } from '../infrastructure/ai/prompts/essay-transcription.prompt.ts';
import { unconfiguredAccessRevocation } from '../infrastructure/auth/unconfigured.access-revocation.adapter.ts';
import { unconfiguredSubscriberRemoval } from '../infrastructure/billing/unconfigured.subscription-provider.adapter.ts';
import { createLogger } from '../infrastructure/observability/logger.ts';
import { createMetrics, type Metrics, startMetricsServer } from '../infrastructure/observability/metrics.ts';
import { createDatabase } from '../infrastructure/persistence/database.ts';
import { aiUsageRepository } from '../infrastructure/persistence/essay.repository.ts';
import { drizzleUnitOfWork } from '../infrastructure/persistence/unit-of-work.ts';
import { expoPush } from '../infrastructure/push/expo.push.adapter.ts';
import { bullmqQueue } from '../infrastructure/queue/bullmq.queue.adapter.ts';
import { createProducerConnection, createWorkerConnection } from '../infrastructure/queue/connections.ts';
import { makeAccountDeletionProcessor } from '../workers/account-deletion/account-deletion.worker.ts';
import { makeBillingProcessor } from '../workers/billing/billing.worker.ts';
import { type AiPrices, aiCostUsd, makeEssayCorrectionProcessor } from '../workers/essay-correction/essay-correction.worker.ts';
import { makeMockExamProcessor } from '../workers/mock-exam-processing/mock-exam-processing.worker.ts';
import { makeNotificationsProcessor } from '../workers/notifications/notifications.worker.ts';
import { makeProjectionsProcessor } from '../workers/projections/projections.worker.ts';
import { aiConnectionFromEnv, aiPricesFromEnv, correctionRules } from './ai.ts';
import { appleRevocationFromEnv } from './apple.ts';
import { subscriptionProviderFromEnv, testPurchasePolicyFromEnv } from './billing.ts';
import { intEnv, numberEnv, optionalEnv, requireEnv, requirePositiveInt } from './env.ts';
import { onShutdown } from './shutdown.ts';
import { essayImagesFromEnv, storageClientFromEnv } from './storage.ts';

const PROJECTIONS_CONCURRENCY = 5;
const MOCK_EXAMS_CONCURRENCY = 5;
const ACCOUNT_DELETIONS_CONCURRENCY = 1;
// O Expo aceita 600 avisos por segundo por projeto; 100 eventos por segundo deixam folga para quem
// tem mais de um aparelho. Valores iniciais a calibrar no teste de carga.
const NOTIFICATIONS_CONCURRENCY = 5;
const NOTIFICATIONS_PER_MINUTE = 6_000;
// O RevenueCat aceita 480 consultas por minuto por projeto.
const BILLING_CONCURRENCY = 2;
const BILLING_PER_MINUTE = 300;
const PUSH_TIMEOUT_MS = 10_000;
const ALL_QUEUES: QueueName[] = ['essay-correction', 'mock-exam-processing', 'projections', 'notifications', 'billing', 'account-deletion', 'dead-letter'];

const logger = createLogger('worker', optionalEnv('LOG_LEVEL'));
const metrics = createMetrics('worker');
const redisUrl = requireEnv('REDIS_URL');
const db = createDatabase(requireEnv('DATABASE_URL'));
const producer = createProducerConnection(redisUrl, logger);
const queue = bullmqQueue({ producer, createWorkerConnection: () => createWorkerConnection(redisUrl, logger), logger });
const uow = drizzleUnitOfWork(db);
const now = () => new Date();
const images = essayImagesFromEnv(storageClientFromEnv(), logger);
const subscriptions = subscriptionProviderFromEnv(now);
const acceptsTestPurchases = testPurchasePolicyFromEnv();

queue.port.consume('projections', makeProjectionsProcessor({ uow, logger }), { concurrency: PROJECTIONS_CONCURRENCY });
queue.port.consume('mock-exam-processing', makeMockExamProcessor({ uow, logger, now, newId: randomUUID }), { concurrency: MOCK_EXAMS_CONCURRENCY });

queue.port.consume(
  'account-deletion',
  makeAccountDeletionProcessor({
    uow,
    images,
    revocation: appleRevocationFromEnv(now) ?? unconfiguredAccessRevocation(),
    subscriptions: subscriptions ?? unconfiguredSubscriberRemoval,
    logger,
    now,
    newId: randomUUID,
  }),
  { concurrency: ACCOUNT_DELETIONS_CONCURRENCY },
);

// Sem o provedor, a fila não é consumida: um pedido aceito continua nela até a chave ser configurada.
if (subscriptions) {
  const sync = makeSyncSubscriptionHandler({ uow, provider: subscriptions, now, acceptsTestPurchases });
  queue.port.consume(
    'billing',
    makeBillingProcessor({ uow, sync, logger, now, newId: randomUUID }),
    { concurrency: BILLING_CONCURRENCY, ratePerMinute: BILLING_PER_MINUTE },
  );
} else {
  logger.warn({}, 'RevenueCat não configurado: a fila billing não será consumida');
}

/** Conta os avisos por resultado sem mudar o comportamento do adaptador. */
function meteredPush(push: PushPort, m: Metrics): PushPort {
  return {
    async send(tokens, notice) {
      try {
        const outcomes = await push.send(tokens, notice);
        for (const outcome of outcomes) m.pushNotifications.inc({ outcome: outcome.replace('-', '_') });
        return outcomes;
      } catch (err) {
        m.pushNotifications.inc({ outcome: 'failed' }, tokens.length);
        throw err;
      }
    },
  };
}

const push = expoPush({ timeoutMs: PUSH_TIMEOUT_MS, accessToken: optionalEnv('EXPO_ACCESS_TOKEN') });
queue.port.consume(
  'notifications',
  makeNotificationsProcessor({ uow, push: meteredPush(push, metrics), logger, now, newId: randomUUID }),
  { concurrency: NOTIFICATIONS_CONCURRENCY, ratePerMinute: NOTIFICATIONS_PER_MINUTE },
);

metrics.queueGauges(() => queue.queueStats(ALL_QUEUES, now()));
// O mês do orçamento segue a cobrança do provedor (UTC), não a janela da cota do aluno. A métrica só
// expõe o valor configurado: o freio que pausa a fila (§10.5 do guia) depende de aprovação.
const startOfUtcMonth = () => {
  const n = now();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), 1));
};
metrics.aiBudgetGauges(() => aiUsageRepository(db).costSince(startOfUtcMonth()), numberEnv('AI_MONTHLY_BUDGET_USD'));

/** Conta chamadas, tokens e custo da IA sem mudar o comportamento do adaptador. */
function metered(ai: AiPort, prices: AiPrices, m: Metrics): AiPort {
  const count = async (call: Promise<AiOutput>) => {
    try {
      const output = await call;
      m.aiRequests.inc({ outcome: 'success' });
      m.aiTokens.inc({ kind: 'input' }, output.usage.inputTokens);
      m.aiTokens.inc({ kind: 'cached_input' }, output.usage.cachedInputTokens);
      m.aiTokens.inc({ kind: 'output' }, output.usage.outputTokens);
      m.aiCost.inc(aiCostUsd(output.usage, prices));
      return output;
    } catch (err) {
      m.aiRequests.inc({ outcome: err instanceof PermanentAiError ? 'rejected' : 'failed' });
      throw err;
    }
  };
  return {
    transcribeEssay: (input, opts) => count(ai.transcribeEssay(input, opts)),
    correctEssay: (input, opts) => count(ai.correctEssay(input, opts)),
  };
}

// A versão do prompt só é ativada por configuração, depois da comparação com corretores. Sem ela, a fila
// não é consumida: as redações aceitas continuam nela, sem se perder, até o Worker poder atendê-las.
const promptVersion = optionalEnv('AI_PROMPT_VERSION');
const prompt = promptVersion ? essayCorrectionPrompts[promptVersion] : undefined;
if (prompt) {
  const prices = aiPricesFromEnv();
  const timeoutMs = requirePositiveInt('AI_TIMEOUT_MS');
  const { baseURL, apiKey, simulated } = aiConnectionFromEnv();
  if (simulated) logger.warn({}, 'IA simulada: as transcrições e as notas são inventadas');
  const ai = openAiAdapter({ baseURL, apiKey, model: requireEnv('AI_MODEL'), timeoutMs, prompts: essayCorrectionPrompts, transcriptionPrompts: essayTranscriptionPrompts });
  queue.port.consume(
    'essay-correction',
    makeEssayCorrectionProcessor({
      uow,
      ai: metered(ai, prices, metrics),
      images,
      logger,
      now,
      newId: randomUUID,
      ...correctionRules(prompt),
      prices,
      timeoutMs,
    }),
    { concurrency: intEnv('ESSAY_WORKER_CONCURRENCY', 2), ratePerMinute: numberEnv('ESSAY_RATE_LIMIT_PER_MIN') },
  );
} else {
  logger.warn({ promptVersion }, 'Prompt de correção não registrado: a fila essay-correction não será consumida');
}

const metricsServer = startMetricsServer(
  intEnv('METRICS_PORT', 9464),
  () => metrics.registry.metrics(),
  metrics.registry.contentType,
);
logger.info({}, 'Workers iniciados');

onShutdown(logger, async () => {
  // Fecha os Workers primeiro: o job em andamento termina antes de o banco ser desconectado.
  await queue.port.close();
  metricsServer.close();
  await Promise.all([db.$client.end(), producer.quit()]);
});
