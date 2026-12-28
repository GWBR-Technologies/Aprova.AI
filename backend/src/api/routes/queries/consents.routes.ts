import type { FastifyInstance } from 'fastify';

import type { makeGetConsentsHandler } from '../../../application/queries/get-consents.handler.ts';

export function registerConsentRoutes(app: FastifyInstance, getConsents: ReturnType<typeof makeGetConsentsHandler>) {
  app.get('/me/consents', (request) => getConsents(request.userId));
}
