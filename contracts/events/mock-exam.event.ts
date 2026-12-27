import type { EventEnvelope } from './event-envelope.ts';

type MockExamRef = { mockExamId: string; userId: string };

export type MockExamCompleted = EventEnvelope<'MockExamCompleted', MockExamRef>;
/** O gabarito de uma prova mudou: corrige de novo um simulado já concluído. */
export type MockExamRegradeRequested = EventEnvelope<'MockExamRegradeRequested', MockExamRef>;
/** Pode se repetir para o mesmo simulado: quem consome substitui o resultado, em vez de somar. */
export type MockExamProcessed = EventEnvelope<'MockExamProcessed', MockExamRef>;
