import { sql } from 'drizzle-orm';
import {
  bigint,
  bigserial,
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  numeric,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

import type { OutboxMessage } from '../../application/messages.ts';
import type { PendingRevocation } from '../../application/ports/account.port.ts';
import type { AiStep } from '../../application/ports/essay-store.port.ts';
import { SUBSCRIPTION_STATUSES, type SubscriptionStatus } from '../../domain/billing/subscription.ts';
import { read, users, write } from './schema-base.ts';
import { essayThemes } from './schema-content.ts';

import type { CommandAccepted } from '@contracts/commands/command-envelope.ts';
import type { CompleteMockExamPayload } from '@contracts/commands/complete-mock-exam.command.ts';
import type { FeedbackReason, FeedbackScreen } from '@contracts/commands/submit-feedback.command.ts';
import type { ConsentPurpose } from '@contracts/commands/record-consent.command.ts';
import type { Plan, SubscriptionPeriod, SubscriptionStore } from '@contracts/queries/get-entitlements.query.ts';
import type { EssayResult } from '@contracts/queries/essay-result.ts';
import type { OptionId } from '@contracts/queries/get-exam-paper-questions.query.ts';
import type { EssayFailureCode, EssayStatus } from '@contracts/queries/get-essay.query.ts';
import type { MockExamResult, MockExamStatus } from '@contracts/queries/get-mock-exam-result.query.ts';

// Espelha o SQL do §5 do guia de implementação do back-end; mudanças entram por nova migração.

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});

const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export { read, users, write } from './schema-base.ts';

export const refreshTokens = write.table('refresh_tokens', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id),
  familyId: uuid('family_id').notNull(),
  tokenHash: bytea('token_hash').notNull().unique(), // SHA-256; o token em si nunca é guardado
  expiresAt: timestamptz('expires_at').notNull(),
  revokedAt: timestamptz('revoked_at'),
  createdAt: timestamptz('created_at').notNull().defaultNow(),
});

export const entitlements = write.table(
  'entitlements',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id),
    plan: text('plan').$type<Plan>().notNull(),
    validUntil: timestamptz('valid_until'), // nulo: sem expiração
    updatedAt: timestamptz('updated_at').notNull().defaultNow(),
  },
  (t) => [check('entitlements_plan_check', sql`${t.plan} IN ('FREE', 'PREMIUM')`)],
);

// O que o provedor informou da loja. Dela sai write.entitlements, que é o que o resto do sistema lê.
export const subscriptions = write.table(
  'subscriptions',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id),
    store: text('store').$type<SubscriptionStore>().notNull(),
    purchaseId: text('purchase_id').notNull(),
    period: text('period').$type<SubscriptionPeriod>().notNull(),
    status: text('status').$type<SubscriptionStatus>().notNull(),
    periodEndsAt: timestamptz('period_ends_at').notNull(),
    graceEndsAt: timestamptz('grace_ends_at'),
    willRenew: boolean('will_renew').notNull(),
    readAt: timestamptz('read_at').notNull(), // hora da leitura no provedor
  },
  (t) => [
    unique('subscriptions_purchase').on(t.store, t.purchaseId), // uma compra é de uma conta só
    check('subscriptions_store_check', sql`${t.store} IN ('APP_STORE', 'PLAY_STORE')`),
    check('subscriptions_period_check', sql`${t.period} IN ('MONTHLY', 'ANNUAL')`),
    check('subscriptions_status_check', sql`${t.status} IN (${sql.raw(SUBSCRIPTION_STATUSES.map((s) => `'${s}'`).join(', '))})`),
  ],
);

export const commandLog = write.table(
  'command_log',
  {
    userId: uuid('user_id').notNull(),
    commandId: uuid('command_id').notNull(),
    commandType: text('command_type').notNull(),
    payloadHash: bytea('payload_hash').notNull(), // SHA-256 do payload em JSON canônico
    response: jsonb('response').$type<CommandAccepted>().notNull(),
    receivedAt: timestamptz('received_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.commandId] })],
);

export const essays = write.table(
  'essays',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    commandId: uuid('command_id').notNull(),
    // Tema e páginas só são nulos nas redações anteriores ao envio por foto.
    themeId: uuid('theme_id').references(() => essayThemes.id),
    themeVersion: integer('theme_version'),
    pageCount: integer('page_count'),
    text: text('text'), // transcrição da folha, gravada pelo Worker
    status: text('status').$type<EssayStatus>().notNull(),
    quotaPeriod: text('quota_period').notNull(), // 'AAAA-MM' em America/Sao_Paulo
    quotaRefunded: boolean('quota_refunded').notNull().default(false),
    version: integer('version').notNull().default(1),
    result: jsonb('result').$type<EssayResult>(),
    promptVersion: text('prompt_version'),
    model: text('model'),
    failureCode: text('failure_code').$type<EssayFailureCode>(),
    submittedAt: timestamptz('submitted_at'), // hora do aparelho; nula nas redações anteriores à coluna
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at').notNull().defaultNow(),
  },
  (t) => [
    check('essays_status_check', sql`${t.status} IN ('processing', 'completed', 'failed')`),
    index('essays_user_created').on(t.userId, t.createdAt.desc()),
  ],
);

// Histórico de aceites e revogações: o último registro de cada finalidade é o que vale.
export const consents = write.table(
  'consents',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    commandId: uuid('command_id').notNull(),
    purpose: text('purpose').$type<ConsentPurpose>().notNull(),
    version: text('version').notNull(),
    granted: boolean('granted').notNull(),
    recordedAt: timestamptz('recorded_at').notNull(),
  },
  (t) => [
    check('consents_purpose_check', sql`${t.purpose} IN ('essay_ai')`),
    index('consents_user_purpose').on(t.userId, t.purpose, t.id.desc()),
  ],
);

// Relatos dos alunos para a equipe. Sem chave para a questão: o relato vale mesmo se ela sair do acervo.
export const feedback = write.table(
  'feedback',
  {
    id: uuid('id').primaryKey(), // commandId do envio
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    reason: text('reason').$type<FeedbackReason>().notNull(),
    message: text('message'),
    questionId: uuid('question_id'), // nulo: relato geral
    answerKeyVersion: integer('answer_key_version'),
    selectedOption: text('selected_option').$type<OptionId>(),
    screen: text('screen').$type<FeedbackScreen>().notNull(),
    contentRevision: bigint('content_revision', { mode: 'number' }).notNull(),
    appVersion: text('app_version').notNull(),
    platform: text('platform').$type<'ios' | 'android'>().notNull(),
    osVersion: text('os_version').notNull(),
    createdAt: timestamptz('created_at').notNull(), // hora do aparelho
    receivedAt: timestamptz('received_at').notNull(),
  },
  (t) => [
    check('feedback_reason_check', sql`${t.reason} IN ('answer_key', 'text', 'image', 'subject', 'other')`),
    index('feedback_received').on(t.receivedAt, t.id),
    index('feedback_user').on(t.userId, t.receivedAt),
  ],
);

export const essayQuota = write.table(
  'essay_quota',
  {
    userId: uuid('user_id').notNull(),
    period: text('period').notNull(),
    used: integer('used').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.period] }), check('essay_quota_used_check', sql`${t.used} >= 0`)],
);

// Sem uso desde a migração 0004: as respostas de treino vão para practice_answers.
export const questionAnswers = write.table('question_answers', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  commandId: uuid('command_id').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  answeredAt: timestamptz('answered_at').notNull(),
});

export const routineProgress = write.table('routine_progress', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  commandId: uuid('command_id').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  recordedAt: timestamptz('recorded_at').notNull(),
});

export const mockExams = write.table(
  'mock_exams',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull(),
    commandId: uuid('command_id').notNull(),
    payload: jsonb('payload').$type<CompleteMockExamPayload>().notNull(),
    status: text('status').$type<MockExamStatus>().notNull(),
    version: integer('version').notNull().default(1),
    result: jsonb('result').$type<MockExamResult>(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at').notNull().defaultNow(),
  },
  (t) => [
    check('mock_exams_status_check', sql`${t.status} IN ('processing', 'completed', 'failed')`),
    index('mock_exams_user').on(t.userId),
  ],
);

export const outbox = write.table(
  'outbox',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    eventId: uuid('event_id').notNull().unique(),
    eventType: text('event_type').notNull(),
    aggregateId: uuid('aggregate_id').notNull(),
    correlationId: uuid('correlation_id').notNull(),
    envelope: jsonb('envelope').$type<OutboxMessage>().notNull(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    publishedAt: timestamptz('published_at'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
  },
  (t) => [index('outbox_pending').on(t.id).where(sql`${t.publishedAt} IS NULL`)],
);

export const processedEvents = write.table(
  'processed_events',
  {
    consumer: text('consumer').notNull(),
    eventId: uuid('event_id').notNull(),
    processedAt: timestamptz('processed_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.consumer, t.eventId] })],
);

export const aiUsage = write.table(
  'ai_usage',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    essayId: uuid('essay_id'), // nulo depois da exclusão da conta: o custo fica, sem vínculo
    step: text('step').$type<AiStep>().notNull().default('correction'), // as linhas antigas são todas de correção
    attempt: integer('attempt').notNull(),
    model: text('model').notNull(),
    promptVersion: text('prompt_version').notNull(),
    inputTokens: integer('input_tokens').notNull(),
    cachedInputTokens: integer('cached_input_tokens').notNull(),
    outputTokens: integer('output_tokens').notNull(),
    costUsd: numeric('cost_usd', { precision: 12, scale: 6, mode: 'number' }).notNull(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (t) => [check('ai_usage_step_check', sql`${t.step} IN ('transcription', 'correction')`)],
);

// Registro mínimo de cada exclusão. Permite refazê-la se um backup anterior for restaurado (§13.3 do guia).
export const accountDeletions = write.table('account_deletions', {
  accountHash: bytea('account_hash').primaryKey(), // SHA-256 do users.id
  requestedAt: timestamptz('requested_at').notNull(),
  completedAt: timestamptz('completed_at'),
  revocation: jsonb('revocation').$type<PendingRevocation>(), // só até o acesso ser revogado no provedor de login
});

// O token é a chave: um aparelho avisa só a última conta que entrou nele.
export const pushTokens = write.table(
  'push_tokens',
  {
    token: text('token').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at').notNull().defaultNow(),
  },
  (t) => [index('push_tokens_user').on(t.userId)],
);

export const essayView = read.table(
  'essay_view',
  {
    essayId: uuid('essay_id').primaryKey(),
    userId: uuid('user_id').notNull(),
    status: text('status').$type<EssayStatus>().notNull(),
    themeId: uuid('theme_id'),
    transcript: text('transcript'),
    result: jsonb('result').$type<EssayResult>(),
    failureCode: text('failure_code').$type<EssayFailureCode>(),
    aggregateVersion: integer('aggregate_version').notNull(),
    createdAt: timestamptz('created_at').notNull(),
    asOf: timestamptz('as_of').notNull(),
  },
  (t) => [index('essay_view_user').on(t.userId, t.createdAt.desc())],
);

// Obsoleta: nunca recebeu linhas. O desempenho é montado na consulta, a partir das outras projeções.
export const performanceSummary = read.table('performance_summary', {
  userId: uuid('user_id').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  asOf: timestamptz('as_of').notNull(),
});

export const mockExamView = read.table(
  'mock_exam_view',
  {
    mockExamId: uuid('mock_exam_id').primaryKey(),
    userId: uuid('user_id').notNull(),
    status: text('status').$type<MockExamStatus>().notNull(),
    result: jsonb('result').$type<MockExamResult>(),
    aggregateVersion: integer('aggregate_version').notNull(),
    createdAt: timestamptz('created_at').notNull(),
    asOf: timestamptz('as_of').notNull(),
  },
  (t) => [index('mock_exam_view_user').on(t.userId, t.createdAt.desc())],
);
