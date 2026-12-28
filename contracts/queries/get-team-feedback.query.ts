import type { FeedbackReason, SubmitFeedbackPayload } from '../commands/submit-feedback.command.ts';
import type { ForeignLanguage, OptionId } from './get-exam-paper-questions.query.ts';
import type { ExamId } from './get-study-profile.query.ts';

/**
 * GET /v1/team/feedback?since=&until=&reason=&questionId=&after=&limit=
 *
 * Só para a equipe: a credencial é uma chave própria, nunca o token do aluno. Sem chave
 * configurada no servidor, a rota responde 404.
 */
export type TeamFeedbackRequest = {
  since?: string; // ISO 8601; recebidos a partir deste instante, inclusive
  until?: string; // ISO 8601; recebidos antes deste instante
  reason?: FeedbackReason;
  questionId?: string;
  after?: string; // nextAfter da página anterior
  limit?: number; // de 1 a 200; padrão 50
};

/** Não leva identificador do aluno. */
export type TeamFeedbackItem = {
  feedbackId: string; // o commandId do envio
  reason: FeedbackReason;
  message: string | null;
  question: {
    questionId: string;
    answerKeyVersion: number;
    selectedOption: OptionId | null;
    // Onde achar a questão; null quando o identificador não está no acervo publicado nem retirado.
    location: { exam: ExamId; year: number; stage: string; number: number; foreignLanguage: ForeignLanguage | null } | null;
  } | null;
  context: SubmitFeedbackPayload['context'];
  createdAt: string; // hora do aparelho, ISO 8601 em UTC
  receivedAt: string; // hora do servidor
};

export type TeamFeedbackView = {
  items: TeamFeedbackItem[]; // do recebido mais recente para o mais antigo
  nextAfter: string | null; // cursor opaco
  asOf: string; // ISO 8601 em UTC
};
