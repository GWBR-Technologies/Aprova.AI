import type { OptionId } from '../queries/get-exam-paper-questions.query.ts';

/**
 * POST /v1/commands/submit-feedback: um relato do aluno para a equipe. Sem evento, como o
 * RecordConsent. Funciona sem conexão pelo outbox.
 */
export type FeedbackReason = 'answer_key' | 'text' | 'image' | 'subject' | 'other';

export type FeedbackScreen = 'practice' | 'review' | 'mock_result' | 'settings';

export type SubmitFeedbackPayload = {
  reason: FeedbackReason; // relato geral (question null) usa sempre 'other'
  message: string | null; // até 500 caracteres; obrigatório quando reason é 'other'
  question: {
    questionId: string;
    answerKeyVersion: number; // a versão que o aluno viu
    selectedOption: OptionId | null; // o que o aluno marcou, se marcou
  } | null;
  context: {
    screen: FeedbackScreen;
    contentRevision: number; // revisão do acervo no aparelho; 0 sem pacote
    appVersion: string; // até 30 caracteres
    platform: 'ios' | 'android';
    osVersion: string; // até 30 caracteres
  };
};

/** Acompanha RATE_LIMITED quando o aluno passa do limite de relatos. */
export type FeedbackLimitDetails = { dailyLimit: number };
