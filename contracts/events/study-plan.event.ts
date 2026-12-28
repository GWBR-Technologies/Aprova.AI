import type { EventEnvelope } from './event-envelope.ts';

// Há um perfil e um cronograma por aluno, então o aggregateId dos dois eventos é o userId. Os
// valores não vão no evento: o projetor lê o estado atual no banco.
export type StudyProfileUpdated = EventEnvelope<'StudyProfileUpdated', { userId: string }>;
export type StudyScheduleSaved = EventEnvelope<'StudyScheduleSaved', { userId: string }>;
