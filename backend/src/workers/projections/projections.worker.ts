import { projectEssayThemeView } from '../../application/events/essay-theme-view.projector.ts';
import { projectEssayView } from '../../application/events/essay-view.projector.ts';
import { projectExamPaperView } from '../../application/events/exam-paper-view.projector.ts';
import { projectFocusDaily } from '../../application/events/focus-daily.projector.ts';
import { projectMockExamView } from '../../application/events/mock-exam-view.projector.ts';
import { projectStudyProfileView, projectStudyScheduleView } from '../../application/events/study-plan-view.projector.ts';
import type { Logger } from '../../application/ports/logger.port.ts';
import type { MessageHandler } from '../../application/ports/queue.port.ts';
import type { UnitOfWork } from '../../application/ports/unit-of-work.port.ts';

type Deps = { uow: UnitOfWork; logger: Logger };

export function makeProjectionsProcessor(deps: Deps): MessageHandler {
  return async ({ message }) => {
    switch (message.type) {
      case 'EssaySubmitted':
      case 'EssayCorrected':
      case 'EssayCorrectionFailed':
        await deps.uow.run((tx) => projectEssayView(tx, message.aggregateId));
        return;
      case 'MockExamCompleted':
      case 'MockExamProcessed':
        await deps.uow.run((tx) => projectMockExamView(tx, message.aggregateId));
        return;
      case 'RoutineProgressRecorded':
        await deps.uow.run((tx) => projectFocusDaily(tx, message));
        return;
      case 'StudyProfileUpdated':
        await deps.uow.run((tx) => projectStudyProfileView(tx, message.aggregateId));
        return;
      case 'StudyScheduleSaved':
        await deps.uow.run((tx) => projectStudyScheduleView(tx, message.aggregateId));
        return;
      case 'EssayThemePublished':
      case 'EssayThemeWithdrawn':
        await deps.uow.run((tx) => projectEssayThemeView(tx, message.aggregateId));
        return;
      case 'ExamPaperPublished':
      case 'ExamPaperWithdrawn':
        await deps.uow.run((tx) => projectExamPaperView(tx, message.aggregateId));
        return;
      case 'AccountDeleted':
        // Uma projeção que estava em andamento durante o apagamento pode ter regravado uma linha.
        await deps.uow.run((tx) => tx.accounts.eraseReadModels(message.aggregateId));
        return;
      default:
        // O projetor de desempenho depende dos campos definidos com o produto. Os fatos continuam
        // em write.practice_answers e write.focus_sessions e serão reaplicados quando ele existir.
        deps.logger.debug({ type: message.type, eventId: message.eventId }, 'Evento sem projetor implementado');
    }
  };
}
