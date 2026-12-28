import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { makeRequestAccountDeletionHandler } from '../../../application/commands/request-account-deletion.handler.ts';
import { registerCommand } from './command-route.ts';

import type { RequestAccountDeletionPayload } from '@contracts/commands/request-account-deletion.command.ts';

const requestAccountDeletionPayloadSchema = z.object({
  appleAuthorizationCode: z.string().min(1).max(2_048).optional(),
}) satisfies z.ZodType<RequestAccountDeletionPayload>;

export function registerAccountCommands(app: FastifyInstance, requestAccountDeletion: ReturnType<typeof makeRequestAccountDeletionHandler>) {
  registerCommand(app, 'request-account-deletion', requestAccountDeletionPayloadSchema, requestAccountDeletion);
}
