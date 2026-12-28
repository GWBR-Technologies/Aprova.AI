import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { makeRefreshEntitlementsHandler } from '../../../application/commands/refresh-entitlements.handler.ts';
import { registerCommand } from './command-route.ts';

import type { RefreshEntitlementsPayload } from '@contracts/commands/refresh-entitlements.command.ts';

const refreshEntitlementsPayloadSchema = z.object({}) satisfies z.ZodType<RefreshEntitlementsPayload>;

export function registerBillingCommands(app: FastifyInstance, refreshEntitlements: ReturnType<typeof makeRefreshEntitlementsHandler>) {
  registerCommand(app, 'refresh-entitlements', refreshEntitlementsPayloadSchema, refreshEntitlements);
}
