import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { makeRegisterPushTokenHandler } from '../../../application/commands/register-push-token.handler.ts';
import { registerCommand } from './command-route.ts';

import type { RegisterPushTokenPayload } from '@contracts/commands/register-push-token.command.ts';

// O serviço do Expo aceita os prefixos ExponentPushToken e ExpoPushToken.
const registerPushTokenSchema = z.object({
  token: z
    .string()
    .max(256)
    .regex(/^Expo(nent)?PushToken\[[\w:-]+\]$/),
}) satisfies z.ZodType<RegisterPushTokenPayload>;

export function registerPushTokenCommands(app: FastifyInstance, registerPushToken: ReturnType<typeof makeRegisterPushTokenHandler>) {
  registerCommand(app, 'register-push-token', registerPushTokenSchema, registerPushToken);
}
