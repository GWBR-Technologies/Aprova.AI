import { randomBytes, randomUUID } from 'node:crypto';

import { CommandIdConflict } from '../../src/application/errors.ts';
import type { OutboxMessage } from '../../src/application/messages.ts';
import type { AccountDeletionRecord, PendingRevocation } from '../../src/application/ports/account.port.ts';
import type { StoredRefreshToken } from '../../src/application/ports/auth.port.ts';
import type { ConsentReader, ConsentRecord } from '../../src/application/ports/consent.port.ts';
import type { AiUsageRecord, EssayRecord } from '../../src/application/ports/essay-store.port.ts';
import { SUBSCRIPTION_SYNC_CONSUMER } from '../../src/application/ports/processed-events.port.ts';
import type { StoredSubscription } from '../../src/application/ports/subscription.port.ts';
import type { EssayViewRow, MockExamViewRow, ReadStore } from '../../src/application/ports/read-models.port.ts';
import type { FeedbackRecord } from '../../src/application/ports/feedback.port.ts';
import type { MockExamRecord, QuestionAnswerRecord } from '../../src/application/ports/study-records.port.ts';
import type { Tx, UnitOfWork } from '../../src/application/ports/unit-of-work.port.ts';
import { quotaPeriod, startOfNextPeriod } from '../../src/domain/essay/quota-period.ts';
import { canonicalJson, sha256 } from '../../src/infrastructure/persistence/canonical-json.ts';

import { bindContent, contentReadStoreOf, type ContentState, emptyContentState, exampleTheme } from './content-memory-store.ts';
import { bindStudyDays, studyDayReadStoreOf, type StudyDayState } from './study-day-memory-store.ts';
import { bindQuestionProgress, questionProgressReadStoreOf, type QuestionProgressState } from './question-progress-memory-store.ts';
import { bindStudy, emptyStudyState, studyReadStoreOf, type StudyState } from './study-memory-store.ts';

import type { CommandAccepted } from '@contracts/commands/command-envelope.ts';
import type { CompleteMockExamPayload } from '@contracts/commands/complete-mock-exam.command.ts';
import type { Plan } from '@contracts/queries/get-entitlements.query.ts';

// Dublê de teste em memória com a mesma semântica dos repositórios Drizzle, para exercitar os
// handlers sem Postgres. Cada run() trabalha numa cópia do estado e só a confirma se não houver erro.
// Não reproduz concorrência: isso é coberto pelos testes de integração com o banco real.

export const TEST_CONSENT_VERSION = 'teste-1';

/** Regras de envio usadas nos testes, com a versão de consentimento de acceptAi. */
export const TEST_ESSAY_RULES = { monthlyLimit: 5, dailyLimit: 10, monthlyFailedLimit: 10, consentVersion: TEST_CONSENT_VERSION };

type State = {
  commandLog: Map<string, { type: string; hash: string; response: CommandAccepted | null; receivedAt: Date }>;
  outbox: { id: number; message: OutboxMessage; publishedAt: Date | null; attempts: number; lastError: string | null }[];
  processed: Set<string>;
  entitlements: Map<string, { plan: Plan; validUntil: Date | null }>;
  subscriptions: Map<string, StoredSubscription>;
  feedback: Map<string, FeedbackRecord>;
  essays: Map<string, EssayRecord & { promptVersion: string | null; model: string | null; commandId: string; quotaRefunded: boolean; submittedAt: Date }>;
  consents: ({ userId: string; purpose: string } & ConsentRecord)[];
  quota: Map<string, number>;
  aiUsage: (Omit<AiUsageRecord, 'essayId'> & { essayId: string | null })[];
  questionAnswers: QuestionAnswerRecord[];
  study: StudyState;
  content: ContentState;
  mockExams: Map<string, MockExamRecord & { payload: CompleteMockExamPayload }>;
  users: Map<string, string>;
  /** Contas em exclusão ou já excluídas, pelo id. */
  deletions: Map<string, AccountDeletionRecord & { revocation: PendingRevocation | null }>;
  refreshTokens: (StoredRefreshToken & { token: string })[];
  pushTokens: Map<string, string>;
  essayView: Map<string, EssayViewRow>;
  mockExamView: Map<string, MockExamViewRow>;
  questionProgress: QuestionProgressState;
  studyDays: StudyDayState;
  nextOutboxId: number;
};

const emptyState = (): State => ({
  commandLog: new Map(),
  outbox: [],
  processed: new Set(),
  entitlements: new Map(),
  subscriptions: new Map(),
  feedback: new Map(),
  essays: new Map(),
  consents: [],
  quota: new Map(),
  aiUsage: [],
  questionAnswers: [],
  study: emptyStudyState(),
  content: emptyContentState(),
  mockExams: new Map(),
  users: new Map(),
  deletions: new Map(),
  refreshTokens: [],
  pushTokens: new Map(),
  essayView: new Map(),
  mockExamView: new Map(),
  questionProgress: new Map(),
  studyDays: new Map(),
  nextOutboxId: 1,
});

/** Apaga de um mapa as linhas do usuário. */
function dropOwned(rows: Map<string, { userId: string }>, userId: string) {
  for (const [key, row] of rows) if (row.userId === userId) rows.delete(key);
}

function eraseReadModels(s: State, userId: string) {
  for (const view of [s.essayView, s.mockExamView, s.study.profileView, s.study.scheduleView, s.study.focusDaily, s.studyDays, s.questionProgress]) dropOwned(view, userId);
}

function bind(s: State, now: () => Date): Tx {
  return {
    commandLog: {
      async claim(userId, cmd, type) {
        const key = `${userId}|${cmd.commandId}`;
        const hash = canonicalJson(cmd.payload);
        const existing = s.commandLog.get(key);
        if (!existing) {
          s.commandLog.set(key, { type, hash, response: null, receivedAt: now() });
          return { replayed: false };
        }
        if (existing.type !== type || existing.hash !== hash || !existing.response) throw new CommandIdConflict();
        return { replayed: true, response: existing.response };
      },
      async find(userId, cmd, type) {
        const existing = s.commandLog.get(`${userId}|${cmd.commandId}`);
        if (!existing) return null;
        if (existing.type !== type || existing.hash !== canonicalJson(cmd.payload)) throw new CommandIdConflict();
        return existing.response;
      },
      async complete(userId, commandId, response) {
        const entry = s.commandLog.get(`${userId}|${commandId}`);
        if (entry) entry.response = response;
      },
      async countSince(userId, type, since) {
        return [...s.commandLog].filter(([key, c]) => key.startsWith(`${userId}|`) && c.type === type && c.receivedAt >= since).length;
      },
      async deleteReceivedBefore() {
        throw new Error('O dublê não guarda a data dos comandos: a limpeza é testada com o banco real');
      },
    },
    outbox: {
      async add(message) {
        s.outbox.push({ id: s.nextOutboxId++, message, publishedAt: null, attempts: 0, lastError: null });
      },
      async claimPending(limit) {
        return s.outbox.filter((r) => r.publishedAt === null).slice(0, limit).map((r) => ({ id: r.id, message: r.message }));
      },
      async markPublished(ids, at) {
        for (const r of s.outbox) if (ids.includes(r.id)) r.publishedAt = at;
      },
      async recordFailure(ids, error) {
        for (const r of s.outbox) {
          if (!ids.includes(r.id)) continue;
          r.attempts += 1;
          r.lastError = error;
        }
      },
      async requeueStalled(before) {
        let count = 0;
        for (const r of s.outbox) {
          const stalledEssay = r.message.type === 'EssaySubmitted' && s.essays.get(r.message.aggregateId)?.status === 'processing';
          const stalledExam = r.message.type === 'MockExamCompleted' && s.mockExams.get(r.message.aggregateId)?.status === 'processing';
          const deletion = r.message.type === 'AccountDeletionRequested' ? s.deletions.get(r.message.aggregateId) : undefined;
          const stalledDeletion = deletion && (!deletion.completedAt || deletion.revocation);
          const stalledSync = r.message.type === 'SubscriptionSyncRequested' && !s.processed.has(`${SUBSCRIPTION_SYNC_CONSUMER}|${r.message.eventId}`);
          if ((stalledEssay || stalledExam || stalledDeletion || stalledSync) && r.publishedAt !== null && r.publishedAt < before) {
            r.publishedAt = null;
            count += 1;
          }
        }
        return count;
      },
      async deletePublishedBefore(before) {
        const kept = s.outbox.filter((r) => r.publishedAt === null || r.publishedAt >= before);
        const removed = s.outbox.length - kept.length;
        s.outbox = kept;
        return removed;
      },
    },
    processedEvents: {
      async claim(consumer, eventId) {
        const key = `${consumer}|${eventId}`;
        if (s.processed.has(key)) return false;
        s.processed.add(key);
        return true;
      },
      async has(consumer, eventId) {
        return s.processed.has(`${consumer}|${eventId}`);
      },
      async deleteProcessedBefore() {
        throw new Error('O dublê não guarda a data dos eventos: a limpeza é testada com o banco real');
      },
    },
    entitlements: {
      async get(userId, at) {
        const row = s.entitlements.get(userId);
        if (!row || row.plan !== 'PREMIUM') return 'FREE';
        return row.validUntil === null || row.validUntil > at ? 'PREMIUM' : 'FREE';
      },
      async essayQuotaUsage(userId, at) {
        return { used: s.quota.get(`${userId}|${quotaPeriod(at)}`) ?? 0, resetsAt: startOfNextPeriod(at) };
      },
      async set(userId, grant) {
        s.entitlements.set(userId, grant);
      },
    },
    feedback: {
      async insert(record) {
        if (s.feedback.has(record.id)) return false;
        s.feedback.set(record.id, record);
        return true;
      },
      async countSince(userId, since) {
        return [...s.feedback.values()].filter((f) => f.userId === userId && f.receivedAt >= since).length;
      },
      async deleteReceivedBefore(before) {
        const old = [...s.feedback.values()].filter((f) => f.receivedAt < before);
        for (const { id } of old) s.feedback.delete(id);
        return old.length;
      },
    },
    subscriptions: {
      async find(userId) {
        return s.subscriptions.get(userId) ?? null;
      },
      async ownerOf(store, purchaseId) {
        return [...s.subscriptions].find(([, x]) => x.store === store && x.purchaseId === purchaseId)?.[0] ?? null;
      },
      async saveIfNewer(userId, subscription) {
        const current = s.subscriptions.get(userId);
        if (current && current.readAt >= subscription.readAt) return false;
        s.subscriptions.set(userId, subscription);
        return true;
      },
      async findUnchecked({ statuses, endingBefore, since }, limit) {
        const requested = (userId: string) =>
          s.outbox.some(({ message: m }) => m.type === 'SubscriptionSyncRequested' && m.aggregateId === userId && new Date(m.occurredAt) >= since);
        return [...s.subscriptions]
          .filter(([, x]) => statuses.includes(x.status) && (!endingBefore || x.periodEndsAt < endingBefore) && x.readAt < since)
          .filter(([userId]) => !requested(userId))
          .sort(([, a], [, b]) => a.readAt.getTime() - b.readAt.getTime())
          .slice(0, limit)
          .map(([userId]) => userId);
      },
    },
    essays: {
      async insert(essay) {
        if (s.essays.has(essay.id)) return false;
        s.essays.set(essay.id, {
          ...essay,
          text: null,
          quotaRefunded: false,
          status: 'processing',
          version: 1,
          result: null,
          failureCode: null,
          promptVersion: null,
          model: null,
          createdAt: now(),
        });
        return true;
      },
      async find(id) {
        return s.essays.get(id) ?? null;
      },
      async countSince(userId, since) {
        return [...s.essays.values()].filter((e) => e.userId === userId && e.createdAt >= since).length;
      },
      async countUnspent(userId, period) {
        return [...s.essays.values()].filter((e) => e.userId === userId && e.quotaPeriod === period && (e.quotaRefunded || e.status === 'processing')).length;
      },
      async saveTranscript(id, text) {
        const essay = s.essays.get(id);
        if (essay && essay.status === 'processing' && essay.text === null) essay.text = text;
      },
      async clearTranscript(id) {
        const essay = s.essays.get(id);
        if (essay?.status === 'processing') essay.text = null;
      },
      async complete(id, outcome) {
        const essay = s.essays.get(id);
        if (!essay || essay.status !== 'processing') return null;
        Object.assign(essay, { status: 'completed', ...outcome, version: essay.version + 1 });
        return essay;
      },
      async fail(id, failureCode) {
        const essay = s.essays.get(id);
        if (!essay || essay.status !== 'processing') return null;
        Object.assign(essay, { status: 'failed', failureCode, quotaRefunded: true, version: essay.version + 1 });
        return essay;
      },
    },
    consents: {
      async latest(userId, purpose) {
        return s.consents.findLast((c) => c.userId === userId && c.purpose === purpose) ?? null;
      },
      async append(consent) {
        s.consents.push(consent);
      },
    },
    essayQuota: {
      async reserve(userId, period, limit) {
        const key = `${userId}|${period}`;
        const used = s.quota.get(key) ?? 0;
        if (used >= limit) return null;
        s.quota.set(key, used + 1);
        return used + 1;
      },
      async release(userId, period) {
        const key = `${userId}|${period}`;
        const used = s.quota.get(key) ?? 0;
        if (used > 0) s.quota.set(key, used - 1);
      },
    },
    aiUsage: {
      async record(usage) {
        s.aiUsage.push({ ...usage, essayId: s.essays.has(usage.essayId) ? usage.essayId : null });
      },
      async countForEssay(essayId, step) {
        return s.aiUsage.filter((u) => u.essayId === essayId && u.step === step).length;
      },
      async costSince() {
        return s.aiUsage.reduce((sum, u) => sum + u.costUsd, 0);
      },
    },
    questionAnswers: {
      async insert(answer) {
        s.questionAnswers.push(answer);
      },
    },
    ...bindStudy(s.study, now),
    ...bindContent(s.content, now),
    ...bindQuestionProgress(s, now),
    ...bindStudyDays(s, now),
    mockExams: {
      async insert(exam) {
        if (s.mockExams.has(exam.id)) return false;
        s.mockExams.set(exam.id, { ...exam, status: 'processing', version: 1, result: null, createdAt: now() });
        return true;
      },
      async find(id) {
        return s.mockExams.get(id) ?? null;
      },
      async lock(id) {
        return s.mockExams.get(id) ?? null;
      },
      async complete(id, result) {
        const exam = s.mockExams.get(id);
        if (!exam) throw new Error('Simulado não encontrado');
        Object.assign(exam, { status: 'completed', result, version: exam.version + 1 });
        return exam.version;
      },
    },
    accounts: {
      // Mais permissivo que o banco: vários testes usam contas que nunca entraram por login.
      async isActive(userId) {
        return !s.deletions.has(userId);
      },
      async startDeletion(userId) {
        if (s.deletions.has(userId)) return null;
        const key = [...s.users].find(([, id]) => id === userId)?.[0];
        return key ? (key.startsWith('apple|') ? 'apple' : 'google') : null;
      },
      async erase(userId) {
        if (!s.deletions.has(userId)) throw new Error('Conta fora de exclusão');
        eraseReadModels(s, userId);
        for (const [id, essay] of s.essays) {
          if (essay.userId !== userId) continue;
          for (const usage of s.aiUsage) if (usage.essayId === id) usage.essayId = null;
          s.essays.delete(id);
        }
        dropOwned(s.feedback, userId);
        dropOwned(s.mockExams, userId);
        dropOwned(s.study.focusSessions, userId);
        dropOwned(s.study.profiles, userId);
        dropOwned(s.study.schedules, userId);
        for (const map of [s.commandLog, s.quota]) for (const key of [...map.keys()]) if (key.startsWith(`${userId}|`)) map.delete(key);
        s.entitlements.delete(userId);
        s.subscriptions.delete(userId);
        s.consents = s.consents.filter((c) => c.userId !== userId);
        s.questionAnswers = s.questionAnswers.filter((a) => a.userId !== userId);
        s.refreshTokens = s.refreshTokens.filter((t) => t.userId !== userId);
        s.outbox = s.outbox.filter((r) => r.message.type === 'AccountDeletionRequested' || !('userId' in r.message.payload) || r.message.payload.userId !== userId);
        for (const [token, owner] of s.pushTokens) if (owner === userId) s.pushTokens.delete(token);
        for (const [key, id] of s.users) if (id === userId) s.users.delete(key);
      },
      async eraseReadModels(userId) {
        eraseReadModels(s, userId);
      },
    },
    accountDeletions: {
      async open({ userId, requestedAt, revocation }) {
        const existing = s.deletions.get(userId);
        s.deletions.set(userId, existing ? { ...existing, completedAt: null } : { accountHash: sha256(userId).toString('hex'), requestedAt, completedAt: null, revocation });
      },
      async find(userId) {
        return s.deletions.get(userId) ?? null;
      },
      async setRevocation(userId, revocation) {
        const deletion = s.deletions.get(userId);
        if (deletion) deletion.revocation = revocation;
      },
      async complete(userId, at) {
        const deletion = s.deletions.get(userId);
        if (deletion) deletion.completedAt = at;
      },
      async list() {
        return [...s.deletions.values()].map(({ accountHash, requestedAt, completedAt }) => ({ accountHash, requestedAt, completedAt }));
      },
      async addMissing() {
        throw new Error('Refazer exclusões depois de um backup é testado com o banco real');
      },
      async survivors() {
        throw new Error('Refazer exclusões depois de um backup é testado com o banco real');
      },
    },
    users: {
      find: async (provider, subject) => s.users.get(`${provider}|${subject}`) ?? null,
      async findOrCreate(provider, subject) {
        const key = `${provider}|${subject}`;
        const existing = s.users.get(key);
        if (existing) return existing;
        const id = randomUUID();
        s.users.set(key, id);
        return id;
      },
    },
    refreshTokens: {
      async create(userId, familyId, expiresAt) {
        const token = randomBytes(32).toString('base64url');
        s.refreshTokens.push({ id: randomUUID(), userId, familyId, expiresAt, revokedAt: null, token });
        return token;
      },
      async findForUpdate(token) {
        return s.refreshTokens.find((t) => t.token === token) ?? null;
      },
      async revoke(id, at) {
        for (const t of s.refreshTokens) if (t.id === id && !t.revokedAt) t.revokedAt = at;
      },
      async revokeFamily(familyId, at) {
        for (const t of s.refreshTokens) if (t.familyId === familyId && !t.revokedAt) t.revokedAt = at;
      },
      async revokeAllOf(userId, at) {
        for (const t of s.refreshTokens) if (t.userId === userId && !t.revokedAt) t.revokedAt = at;
      },
      async deleteEndedBefore(before) {
        const kept = s.refreshTokens.filter((t) => t.expiresAt >= before && (!t.revokedAt || t.revokedAt >= before));
        const removed = s.refreshTokens.length - kept.length;
        s.refreshTokens = kept;
        return removed;
      },
    },
    pushTokens: {
      async register(userId, token) {
        s.pushTokens.set(token, userId);
      },
      async listByUser(userId) {
        return [...s.pushTokens].filter(([, owner]) => owner === userId).map(([token]) => token);
      },
      async remove(userId, tokens) {
        for (const token of tokens) if (s.pushTokens.get(token) === userId) s.pushTokens.delete(token);
      },
      async removeAllOf(userId) {
        for (const [token, owner] of s.pushTokens) if (owner === userId) s.pushTokens.delete(token);
      },
    },
    readModels: {
      async upsertEssayView(row) {
        const current = s.essayView.get(row.essayId);
        if (current && current.aggregateVersion >= row.aggregateVersion) return false;
        s.essayView.set(row.essayId, { ...row, asOf: now() });
        return true;
      },
      async upsertMockExamView(row) {
        const current = s.mockExamView.get(row.mockExamId);
        if (current && current.aggregateVersion >= row.aggregateVersion) return false;
        s.mockExamView.set(row.mockExamId, { ...row, asOf: now() });
        return true;
      },
    },
  };
}

export function memoryStore(now: () => Date = () => new Date()) {
  let state = emptyState();

  const uow: UnitOfWork = {
    async run(work) {
      const draft = structuredClone(state);
      const result = await work(bind(draft, now));
      state = draft;
      return result;
    },
  };

  const reads: ReadStore = {
    async essay(userId, essayId) {
      const row = state.essayView.get(essayId);
      return row && row.userId === userId ? row : null;
    },
    async essays(userId, page) {
      return [...state.essayView.values()]
        .filter((r) => r.userId === userId && (!page.before || r.createdAt < page.before))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, page.limit);
    },
    async mockExams(userId, page) {
      return [...state.mockExamView.values()]
        .filter((r) => r.userId === userId && (!page.before || r.createdAt < page.before))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, page.limit);
    },
    async mockExam(userId, mockExamId) {
      const row = state.mockExamView.get(mockExamId);
      return row && row.userId === userId ? row : null;
    },
  };

  return {
    uow,
    reads,
    studyReads: studyReadStoreOf(() => state.study),
    questionProgressReads: questionProgressReadStoreOf(() => state.questionProgress),
    studyDayReads: studyDayReadStoreOf(() => state.studyDays),
    contentReads: contentReadStoreOf(() => state.content),
    /** Acesso direto ao estado confirmado, para montar cenários e verificar efeitos. */
    get state() {
      return state;
    },
    get entitlements() {
      return bind(state, now).entitlements;
    },
    get subscriptions() {
      return bind(state, now).subscriptions;
    },
    /** Publica um tema de teste e devolve o id dele. */
    addTheme(status: 'published' | 'withdrawn' = 'published') {
      const id = randomUUID();
      state.content.essayThemes.set(id, exampleTheme({ id, status }));
      return id;
    },
    /** Lê sempre o estado confirmado mais recente, como um repositório fora de transação. */
    consents: {
      latest: (userId, purpose) => bind(state, now).consents.latest(userId, purpose),
    } satisfies ConsentReader,
    /** Registra o aceite da versão de teste para enviar redações à IA. */
    acceptAi(userId: string, version = TEST_CONSENT_VERSION, granted = true) {
      state.consents.push({ userId, purpose: 'essay_ai', version, granted, recordedAt: now() });
    },
    setPlan(userId: string, plan: Plan, validUntil: Date | null = null) {
      state.entitlements.set(userId, { plan, validUntil });
    },
  };
}
