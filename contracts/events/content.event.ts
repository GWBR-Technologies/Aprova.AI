import type { EventEnvelope } from './event-envelope.ts';

// Publicação e retirada do acervo, feitas por operador. O correlationId é o id da operação.
export type ExamPaperPublished = EventEnvelope<'ExamPaperPublished', { paperId: string }>;
export type ExamPaperWithdrawn = EventEnvelope<'ExamPaperWithdrawn', { paperId: string }>;
export type EssayThemePublished = EventEnvelope<'EssayThemePublished', { themeId: string }>;
export type EssayThemeWithdrawn = EventEnvelope<'EssayThemeWithdrawn', { themeId: string }>;
