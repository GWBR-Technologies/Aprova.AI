import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { makeSubmitFeedbackHandler } from '../../../application/commands/submit-feedback.handler.ts';
import { registerCommand } from './command-route.ts';

import type { FeedbackReason, SubmitFeedbackPayload } from '@contracts/commands/submit-feedback.command.ts';

const MESSAGE_MAX = 500;

export const feedbackReasonSchema = z.enum(['answer_key', 'text', 'image', 'subject', 'other']) satisfies z.ZodType<FeedbackReason>;

const versionSchema = z.string().trim().min(1).max(30);
const int32 = z.number().int().max(2_147_483_647);

// O Postgres não guarda o caractere nulo em texto.
const messageSchema = z
  .string()
  .trim()
  .max(MESSAGE_MAX)
  .refine((text) => !text.includes('\0'))
  .transform((text) => text || null)
  .nullable();

const submitFeedbackPayloadSchema = z
  .object({
    reason: feedbackReasonSchema,
    message: messageSchema,
    question: z
      .object({
        questionId: z.uuid(),
        answerKeyVersion: int32.positive(),
        selectedOption: z.enum(['A', 'B', 'C', 'D', 'E']).nullable(),
      })
      .nullable(),
    context: z.object({
      screen: z.enum(['practice', 'review', 'mock_result', 'settings']),
      contentRevision: z.number().int().min(0),
      appVersion: versionSchema,
      platform: z.enum(['ios', 'android']),
      osVersion: versionSchema,
    }),
  })
  .refine(({ reason, message }) => reason !== 'other' || message !== null, { path: ['message'] })
  .refine(({ reason, question }) => reason === 'other' || question !== null, { path: ['question'] }) satisfies z.ZodType<SubmitFeedbackPayload>;

export function registerFeedbackCommands(app: FastifyInstance, submitFeedback: ReturnType<typeof makeSubmitFeedbackHandler>) {
  registerCommand(app, 'submit-feedback', submitFeedbackPayloadSchema, submitFeedback);
}
