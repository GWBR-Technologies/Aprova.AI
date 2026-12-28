import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { makeRecordConsentHandler } from '../../../application/commands/record-consent.handler.ts';
import { registerCommand } from './command-route.ts';

import type { RecordConsentPayload } from '@contracts/commands/record-consent.command.ts';

const recordConsentPayloadSchema = z.object({
  purpose: z.enum(['essay_ai']),
  version: z.string().min(1).max(64),
  granted: z.boolean(),
}) satisfies z.ZodType<RecordConsentPayload>;

export function registerConsentCommands(app: FastifyInstance, recordConsent: ReturnType<typeof makeRecordConsentHandler>) {
  registerCommand(app, 'record-consent', recordConsentPayloadSchema, recordConsent);
}
