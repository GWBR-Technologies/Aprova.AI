import type { AccountDeletionRepository, AccountRepository } from './account.port.ts';
import type { RefreshTokenRepository, UserRepository } from './auth.port.ts';
import type { CommandLogRepository } from './command-log.port.ts';
import type { ContentReadModelWriter } from './content-read-models.port.ts';
import type { ConsentRepository } from './consent.port.ts';
import type { EntitlementRepository } from './entitlement.port.ts';
import type { AiUsageRepository, EssayQuotaRepository, EssayRepository } from './essay-store.port.ts';
import type { EssayThemeCatalog } from './essay-theme.port.ts';
import type { ExamPaperCatalog } from './exam-paper.port.ts';
import type { FeedbackRepository } from './feedback.port.ts';
import type { OutboxRepository } from './outbox.port.ts';
import type { ProcessedEventsRepository } from './processed-events.port.ts';
import type { PushTokenRepository } from './push-token.port.ts';
import type { AnswerHistory, QuestionProgressWriter } from './question-progress.port.ts';
import type { ReadModelWriter } from './read-models.port.ts';
import type { StudyActivity, StudyDayWriter } from './study-day.port.ts';
import type { StudyProfileRepository, StudyScheduleRepository } from './study-plan.port.ts';
import type { StudyReadModelWriter } from './study-read-models.port.ts';
import type { MockExamRepository, QuestionAnswerRepository, RoutineProgressRepository } from './study-records.port.ts';
import type { SubscriptionRepository } from './subscription.port.ts';

/** Repositórios ligados a uma única transação do banco. */
export type Tx = {
  commandLog: CommandLogRepository;
  outbox: OutboxRepository;
  processedEvents: ProcessedEventsRepository;
  entitlements: EntitlementRepository;
  subscriptions: SubscriptionRepository;
  consents: ConsentRepository;
  feedback: FeedbackRepository;
  essays: EssayRepository;
  essayQuota: EssayQuotaRepository;
  aiUsage: AiUsageRepository;
  questionAnswers: QuestionAnswerRepository;
  routineProgress: RoutineProgressRepository;
  mockExams: MockExamRepository;
  studyProfiles: StudyProfileRepository;
  studySchedules: StudyScheduleRepository;
  accounts: AccountRepository;
  accountDeletions: AccountDeletionRepository;
  users: UserRepository;
  refreshTokens: RefreshTokenRepository;
  pushTokens: PushTokenRepository;
  readModels: ReadModelWriter;
  studyReadModels: StudyReadModelWriter;
  essayThemes: EssayThemeCatalog;
  examPapers: ExamPaperCatalog;
  contentReadModels: ContentReadModelWriter;
  answerHistory: AnswerHistory;
  questionProgress: QuestionProgressWriter;
  studyActivity: StudyActivity;
  studyDays: StudyDayWriter;
};

export interface UnitOfWork {
  /** Confirma se `work` terminar; qualquer erro lançado desfaz tudo. */
  run<T>(work: (tx: Tx) => Promise<T>): Promise<T>;
}
