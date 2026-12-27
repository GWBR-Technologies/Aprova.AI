import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { makeSubmitEssayHandler } from '../../../application/commands/submit-essay.handler.ts';
import { registerCommand } from './command-route.ts';

import type { SubmitEssayPayload } from '@contracts/commands/submit-essay.command.ts';

const submitEssayPayloadSchema = (maxPages: number) =>
  z.object({
    essayId: z.uuid(),
    themeId: z.uuid(),
    pageCount: z.number().int().min(1).max(maxPages),
  }) satisfies z.ZodType<SubmitEssayPayload>;

export function registerEssayCommands(
  app: FastifyInstance,
  submitEssay: ReturnType<typeof makeSubmitEssayHandler>,
  maxPages: number,
) {
  registerCommand(app, 'submit-essay', submitEssayPayloadSchema(maxPages), submitEssay);
}
