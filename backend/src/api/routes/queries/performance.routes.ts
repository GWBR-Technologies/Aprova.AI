import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { makeGetPerformanceSummaryHandler } from '../../../application/queries/get-performance-summary.handler.ts';
import type { makeGetQuestionProgressHandler } from '../../../application/queries/get-question-progress.handler.ts';
import { parseInput } from '../../errors.ts';

import type { QuestionProgressRequest } from '@contracts/queries/get-question-progress.query.ts';

const progressQuery = z.object({
  after: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
}) satisfies z.ZodType<QuestionProgressRequest>;

export type PerformanceQueryHandlers = {
  getPerformanceSummary: ReturnType<typeof makeGetPerformanceSummaryHandler>;
  getQuestionProgress: ReturnType<typeof makeGetQuestionProgressHandler>;
};

export function registerPerformanceRoutes(app: FastifyInstance, handlers: PerformanceQueryHandlers) {
  app.get('/me/performance', (request) => handlers.getPerformanceSummary(request.userId));
  app.get('/me/question-progress', (request) => handlers.getQuestionProgress(request.userId, parseInput(progressQuery, request.query)));
}
