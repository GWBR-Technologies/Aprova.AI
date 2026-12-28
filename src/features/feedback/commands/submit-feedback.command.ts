import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { FeedbackReason, FeedbackScreen, SubmitFeedbackPayload } from '@contracts/commands/submit-feedback.command';

import type { ReportedQuestion } from '@/constants/feedback';
import { library } from '@/core/content/instance';
import { deliverCommand, type Delivery } from '@/core/outbox/commands';

export type FeedbackDraft = {
  reason: FeedbackReason;
  message: string;
  question: ReportedQuestion | null;
  screen: FeedbackScreen;
};

// Limite de `appVersion` e `osVersion` no contrato.
const VERSION_MAX = 30;

/** Vai pelo outbox: sem conexão, o relato espera no aparelho. */
export async function submitFeedback(userId: string, { reason, message, question, screen }: FeedbackDraft): Promise<Delivery> {
  // Sem acervo legível, o relato segue assim mesmo, com a revisão 0.
  const contentRevision = await library.revision().catch(() => 0);
  const text = message.trim();
  const payload: SubmitFeedbackPayload = {
    // Sem questão, o contrato só aceita "outro".
    reason: question ? reason : 'other',
    message: text === '' ? null : text,
    question,
    context: {
      screen,
      contentRevision,
      appVersion: (Constants.expoConfig?.version ?? '').slice(0, VERSION_MAX),
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      osVersion: String(Platform.Version).slice(0, VERSION_MAX),
    },
  };
  return deliverCommand(userId, 'submit-feedback', payload);
}
