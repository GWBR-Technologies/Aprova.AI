import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { makeGetEssayHandler } from '../../../application/queries/get-essay.handler.ts';
import type { makeGetEssayListHandler } from '../../../application/queries/get-essay-list.handler.ts';
import { parseInput } from '../../errors.ts';
import { instantSchema } from '../../schemas.ts';

const listQuery = z.object({
  before: instantSchema.transform((v) => new Date(v)).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const params = z.object({ essayId: z.uuid() });

export function registerEssayRoutes(
  app: FastifyInstance,
  handlers: { getEssay: ReturnType<typeof makeGetEssayHandler>; getEssayList: ReturnType<typeof makeGetEssayListHandler> },
) {
  app.get('/me/essays', (request) => handlers.getEssayList(request.userId, parseInput(listQuery, request.query)));

  app.get('/essays/:essayId', (request) => handlers.getEssay(request.userId, parseInput(params, request.params).essayId));
}
