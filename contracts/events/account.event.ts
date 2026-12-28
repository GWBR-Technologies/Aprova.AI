import type { EventEnvelope } from './event-envelope.ts';

// O aggregateId é o userId. A conta passa por duas versões: 1, em exclusão; 2, excluída.
export type AccountDeletionRequested = EventEnvelope<'AccountDeletionRequested', { userId: string }>;
export type AccountDeleted = EventEnvelope<'AccountDeleted', { userId: string }>;
