import { projectEssayView } from '../../application/events/essay-view.projector.ts';
import { projectMockExamView } from '../../application/events/mock-exam-view.projector.ts';
import type { OutboxMessage } from '../../application/messages.ts';
import type { Logger } from '../../application/ports/logger.port.ts';
import { PermanentPushError, type PushPort, TransientPushError } from '../../application/ports/push.port.ts';
import { type Delivery, type MessageHandler, PermanentFailure } from '../../application/ports/queue.port.ts';
import type { UnitOfWork } from '../../application/ports/unit-of-work.port.ts';

import type { PushNotice } from '@contracts/events/push-notice.event.ts';

const CONSUMER = 'notifications';

type Deps = { uow: UnitOfWork; push: PushPort; logger: Logger; now: () => Date; newId: () => string };
type NoticeEvent = Extract<OutboxMessage, { type: PushNotice['type'] }>;

const isNoticeEvent = (message: OutboxMessage): message is NoticeEvent =>
  message.type === 'EssayCorrected' || message.type === 'EssayCorrectionFailed' || message.type === 'MockExamProcessed';

/**
 * Avisa os aparelhos do usuário que há algo novo para consultar. O envio acontece fora de transação
 * e o eventId só é registrado depois dele: uma queda no meio repete o aviso, em vez de perdê-lo, e o
 * aviso repetido substitui o anterior no aparelho.
 */
export function makeNotificationsProcessor(deps: Deps): MessageHandler {
  async function notify(message: NoticeEvent) {
    const { userId } = message.payload;
    const tokens = await deps.uow.run(async (tx) => {
      if (await tx.processedEvents.has(CONSUMER, message.eventId)) return [];
      // Só a recusa explícita silencia. Sem escolha gravada, vale a permissão do sistema, sem a qual o
      // aparelho nem teria registrado o token.
      if ((await tx.studyProfiles.find(userId))?.pushEnabled === false) return [];
      const owned = await tx.pushTokens.listByUser(userId);
      // As filas projections e notifications não têm ordem entre si. A projeção é idempotente, então é
      // aplicada também aqui: quando o aviso chega, a consulta já devolve o estado novo.
      if (owned.length > 0) await (message.type === 'MockExamProcessed' ? projectMockExamView : projectEssayView)(tx, message.aggregateId);
      return owned;
    });
    if (tokens.length === 0) return;

    // Montado campo a campo: nada mais do evento sai do servidor (contracts/events/push-notice.event.ts).
    const notice: PushNotice = { type: message.type, aggregateId: message.aggregateId, correlationId: message.correlationId };
    const outcomes = await deps.push.send(tokens, notice);

    const invalid = tokens.filter((_, i) => outcomes[i] === 'invalid-token');
    // Removidos já, mesmo que outro aparelho peça nova tentativa.
    if (invalid.length > 0) await deps.uow.run((tx) => tx.pushTokens.remove(userId, invalid));

    if (outcomes.includes('retry')) throw new TransientPushError('Push: limite de taxa do aparelho');
    if (outcomes.includes('rejected')) throw new PermanentPushError('Push: aviso recusado pelo serviço');

    await deps.uow.run((tx) => tx.processedEvents.claim(CONSUMER, message.eventId));
    deps.logger.info(
      { correlationId: message.correlationId, eventId: message.eventId, sent: tokens.length - invalid.length, removed: invalid.length },
      'Aviso enviado',
    );
  }

  /** Falha final: copia o evento para a dead-letter. O app continua descobrindo o resultado pela consulta periódica. */
  async function failPermanently(delivery: Delivery, message: NoticeEvent, reason: string): Promise<never> {
    await deps.uow.run(async (tx) => {
      if (!(await tx.processedEvents.claim(CONSUMER, message.eventId))) return;
      await tx.outbox.add({
        eventId: deps.newId(),
        type: 'MessageDeadLettered',
        version: 1,
        occurredAt: deps.now().toISOString(),
        aggregateId: message.aggregateId,
        aggregateVersion: message.aggregateVersion,
        correlationId: message.correlationId,
        causationId: message.eventId,
        payload: { queue: CONSUMER, jobId: delivery.jobId, attempts: delivery.attemptsMade + 1, error: reason, original: message },
      });
    });
    throw new PermanentFailure(reason);
  }

  return async (delivery) => {
    const { message } = delivery;
    if (!isNoticeEvent(message)) throw new PermanentFailure(`Evento inesperado: ${message.type}`);
    try {
      await notify(message);
    } catch (err) {
      const isLastAttempt = delivery.attemptsMade + 1 >= delivery.maxAttempts;
      if (err instanceof PermanentPushError || isLastAttempt) {
        await failPermanently(delivery, message, err instanceof Error ? err.message : 'erro desconhecido');
      }
      throw err;
    }
  };
}
