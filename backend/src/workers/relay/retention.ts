import type { UnitOfWork } from '../../application/ports/unit-of-work.port.ts';

const DAY_MS = 24 * 60 * 60_000;

// Prazos da recomendação técnica do Arquiteto. O dos comandos precisa cobrir o reenvio mais demorado do
// app: depois dele, um comando repetido seria aceito como novo.
const OUTBOX_DAYS = 7;
const ENDED_SESSIONS_DAYS = 30;
const COMMAND_LOG_DAYS = 90;
const PROCESSED_EVENTS_DAYS = 90;
const FEEDBACK_MONTHS = 12;

/** Limpeza periódica dos registros técnicos. Roda no relay, porque o papel dos Workers não apaga em write. */
export async function purgeExpired({ uow, now }: { uow: UnitOfWork; now: () => Date }) {
  const daysAgo = (days: number) => new Date(now().getTime() - days * DAY_MS);
  const feedbackLimit = now();
  feedbackLimit.setUTCMonth(feedbackLimit.getUTCMonth() - FEEDBACK_MONTHS);
  // Uma transação por tabela: uma limpeza demorada não segura as outras.
  return {
    outbox: await uow.run((tx) => tx.outbox.deletePublishedBefore(daysAgo(OUTBOX_DAYS))),
    sessions: await uow.run((tx) => tx.refreshTokens.deleteEndedBefore(daysAgo(ENDED_SESSIONS_DAYS))),
    commands: await uow.run((tx) => tx.commandLog.deleteReceivedBefore(daysAgo(COMMAND_LOG_DAYS))),
    processedEvents: await uow.run((tx) => tx.processedEvents.deleteProcessedBefore(daysAgo(PROCESSED_EVENTS_DAYS))),
    feedback: await uow.run((tx) => tx.feedback.deleteReceivedBefore(feedbackLimit)),
  };
}
