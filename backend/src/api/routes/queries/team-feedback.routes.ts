import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { Unauthenticated } from '../../../application/errors.ts';
import type { makeGetTeamFeedbackHandler } from '../../../application/queries/get-team-feedback.handler.ts';
import { parseInput } from '../../errors.ts';
import { cursorSchema, instantSchema } from '../../schemas.ts';
import { feedbackReasonSchema } from '../commands/feedback.commands.ts';

import type { TeamFeedbackRequest } from '@contracts/queries/get-team-feedback.query.ts';

export const teamFeedbackQuery = z.object({
  since: instantSchema.optional(),
  until: instantSchema.optional(),
  reason: feedbackReasonSchema.optional(),
  questionId: z.uuid().optional(),
  after: cursorSchema(/^\d{13}_$/).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
}) satisfies z.ZodType<TeamFeedbackRequest>;

export type TeamAccess = {
  /** Nome de quem usa a chave, ou null se ela não vale. */
  verifyKey: (key: string) => string | null;
  getFeedback: ReturnType<typeof makeGetTeamFeedbackHandler>;
};

declare module 'fastify' {
  interface FastifyRequest {
    /** Nome da chave de equipe, só nas rotas da equipe. */
    teamKey: string;
  }
}

const teamRateLimit = { rateLimit: { max: 30, timeWindow: '1 minute' } };

/** Rotas da equipe, com credencial própria: o token do aluno não vale aqui. */
export function registerTeamFeedbackRoutes(app: FastifyInstance, { verifyKey, getFeedback }: TeamAccess) {
  app.decorateRequest('teamKey', '');
  app.addHook('onRequest', async (request) => {
    const header = request.headers.authorization;
    const name = header?.startsWith('Bearer ') ? verifyKey(header.slice(7)) : null;
    if (!name) throw new Unauthenticated();
    request.teamKey = name;
  });

  app.get('/feedback', { config: teamRateLimit }, async (request, reply) => {
    const filters = parseInput(teamFeedbackQuery, request.query);
    request.log.info({ teamKey: request.teamKey, filters }, 'Relatos consultados pela equipe');
    reply.header('cache-control', 'no-store');
    return getFeedback(filters);
  });
}
