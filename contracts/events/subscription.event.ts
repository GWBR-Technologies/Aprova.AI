import type { EventEnvelope } from './event-envelope.ts';

// Fila `billing`. O aggregateId é o userId. O Worker lê o estado atual no provedor, então a ordem não importa.
export type SubscriptionSyncRequested = EventEnvelope<'SubscriptionSyncRequested', { userId: string }>;
