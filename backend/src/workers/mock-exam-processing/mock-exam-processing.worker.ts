import { gradeCompletedMockExam } from '../../application/events/mock-exam-grading.ts';
import type { Logger } from '../../application/ports/logger.port.ts';
import { type MessageHandler, PermanentFailure } from '../../application/ports/queue.port.ts';
import type { UnitOfWork } from '../../application/ports/unit-of-work.port.ts';

const CONSUMER = 'mock-exam-processing';

type Deps = { uow: UnitOfWork; logger: Logger; now: () => Date; newId: () => string };

/**
 * Corrige simulados por número de acertos. Não há serviço externo no caminho: uma falha é do banco
 * ou do código. O simulado continua em processamento, e o reconciliador do relay o republica.
 */
export function makeMockExamProcessor(deps: Deps): MessageHandler {
  return async ({ message, jobId, attemptsMade, maxAttempts }) => {
    if (message.type !== 'MockExamCompleted' && message.type !== 'MockExamRegradeRequested') {
      throw new PermanentFailure(`Evento inesperado: ${message.type}`);
    }
    try {
      const graded = await deps.uow.run(async (tx) => {
        if (!(await tx.processedEvents.claim(CONSUMER, message.eventId))) return false;
        return gradeCompletedMockExam(tx, message, deps.now(), deps.newId);
      });
      if (graded) deps.logger.info({ correlationId: message.correlationId, eventId: message.eventId }, 'Simulado corrigido');
    } catch (err) {
      const attempts = attemptsMade + 1;
      if (attempts >= maxAttempts) {
        await deps.uow.run(async (tx) => {
          // Consumidor próprio: a cópia para a dead-letter é única, sem impedir uma nova tentativa depois.
          if (!(await tx.processedEvents.claim(`${CONSUMER}:dead-letter`, message.eventId))) return;
          await tx.outbox.add({
            eventId: deps.newId(),
            type: 'MessageDeadLettered',
            version: 1,
            occurredAt: deps.now().toISOString(),
            aggregateId: message.aggregateId,
            aggregateVersion: message.aggregateVersion,
            correlationId: message.correlationId,
            causationId: message.eventId,
            payload: { queue: CONSUMER, jobId, attempts, error: err instanceof Error ? err.message : 'erro desconhecido', original: message },
          });
        });
      }
      throw err;
    }
  };
}
