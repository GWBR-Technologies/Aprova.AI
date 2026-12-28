import type { MessageType } from '../../application/messages.ts';
import type { QueueName } from '../../application/ports/queue.port.ts';

// Contrato de roteamento do §8.1 do guia; muda só junto do §5 e do §6 da arquitetura.
export const ROUTES: Record<MessageType, QueueName[]> = {
  QuestionAnswered: ['projections'],
  RoutineProgressRecorded: ['projections'],
  StudyProfileUpdated: ['projections'],
  StudyScheduleSaved: ['projections'],
  EssayThemePublished: ['projections'],
  EssayThemeWithdrawn: ['projections'],
  ExamPaperPublished: ['projections'],
  ExamPaperWithdrawn: ['projections'],
  EssaySubmitted: ['essay-correction', 'projections'],
  EssayCorrected: ['projections', 'notifications'],
  EssayCorrectionFailed: ['projections', 'notifications'],
  MockExamCompleted: ['mock-exam-processing', 'projections'],
  MockExamRegradeRequested: ['mock-exam-processing'],
  MockExamProcessed: ['projections', 'notifications'],
  SubscriptionSyncRequested: ['billing'],
  AccountDeletionRequested: ['account-deletion'],
  AccountDeleted: ['projections'],
  MessageDeadLettered: ['dead-letter'],
};
