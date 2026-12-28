import { DrizzleQueryError } from 'drizzle-orm';

import type { Tx, UnitOfWork } from '../../application/ports/unit-of-work.port.ts';
import { accountDeletionRepository, accountRepository } from './account.repository.ts';
import { refreshTokenRepository, userRepository } from './auth.repository.ts';
import { commandLogRepository } from './command-log.repository.ts';
import { contentReadModelWriter } from './content-read-models.repository.ts';
import { consentRepository } from './consent.repository.ts';
import type { Database, Executor } from './database.ts';
import { entitlementRepository } from './entitlement.repository.ts';
import { essayThemeCatalog } from './essay-theme.repository.ts';
import { aiUsageRepository, essayQuotaRepository, essayRepository } from './essay.repository.ts';
import { examPaperCatalog } from './exam-paper.repository.ts';
import { feedbackRepository } from './feedback.repository.ts';
import { outboxRepository } from './outbox.repository.ts';
import { processedEventsRepository } from './processed-events.repository.ts';
import { pushTokenRepository } from './push-token.repository.ts';
import { answerHistory, questionProgressWriter } from './question-progress.repository.ts';
import { readModelWriter } from './read-models.repository.ts';
import { studyActivity, studyDayWriter } from './study-day.repository.ts';
import { studyProfileRepository, studyScheduleRepository } from './study-plan.repository.ts';
import { studyReadModelWriter } from './study-read-models.repository.ts';
import { mockExamRepository, questionAnswerRepository, routineProgressRepository } from './study-records.repository.ts';
import { subscriptionRepository } from './subscription.repository.ts';

function bind(db: Executor): Tx {
  return {
    commandLog: commandLogRepository(db),
    outbox: outboxRepository(db),
    processedEvents: processedEventsRepository(db),
    entitlements: entitlementRepository(db),
    subscriptions: subscriptionRepository(db),
    consents: consentRepository(db),
    feedback: feedbackRepository(db),
    essays: essayRepository(db),
    essayQuota: essayQuotaRepository(db),
    aiUsage: aiUsageRepository(db),
    questionAnswers: questionAnswerRepository(db),
    routineProgress: routineProgressRepository(db),
    mockExams: mockExamRepository(db),
    studyProfiles: studyProfileRepository(db),
    studySchedules: studyScheduleRepository(db),
    accounts: accountRepository(db),
    accountDeletions: accountDeletionRepository(db),
    users: userRepository(db),
    refreshTokens: refreshTokenRepository(db),
    pushTokens: pushTokenRepository(db),
    readModels: readModelWriter(db),
    studyReadModels: studyReadModelWriter(db),
    essayThemes: essayThemeCatalog(db),
    examPapers: examPaperCatalog(db),
    contentReadModels: contentReadModelWriter(db),
    answerHistory: answerHistory(db),
    questionProgress: questionProgressWriter(db),
    studyActivity: studyActivity(db),
    studyDays: studyDayWriter(db),
  };
}

/**
 * A mensagem do Drizzle inclui os parâmetros da consulta, entre eles o texto da redação e o token de
 * push, e iria inteira para o log. Aqui sobram só o motivo e o código do Postgres e o SQL sem valores.
 */
export function withoutQueryParams(err: unknown): unknown {
  if (!(err instanceof DrizzleQueryError)) return err;
  const { cause } = err;
  const code = cause && 'code' in cause && typeof cause.code === 'string' ? cause.code : undefined;
  return Object.assign(new Error(`Falha no banco: ${cause?.message ?? 'motivo desconhecido'}`), { code, query: err.query });
}

export function drizzleUnitOfWork(db: Database): UnitOfWork {
  return {
    async run(work) {
      try {
        return await db.transaction((tx) => work(bind(tx)));
      } catch (err) {
        throw withoutQueryParams(err);
      }
    },
  };
}
