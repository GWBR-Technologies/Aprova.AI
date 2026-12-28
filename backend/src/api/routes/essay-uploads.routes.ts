import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { makeCreateEssayUploadHandler } from '../../application/commands/create-essay-upload.handler.ts';
import { parseInput } from '../errors.ts';

import type { CreateEssayUploadRequest } from '@contracts/uploads/essay-upload.ts';

export type EssayUploadLimits = { maxPages: number; maxImageBytes: number };

const requestSchema = ({ maxPages, maxImageBytes }: EssayUploadLimits) =>
  z.object({
    essayId: z.uuid(),
    page: z.number().int().min(1).max(maxPages),
    sizeBytes: z.number().int().min(1).max(maxImageBytes),
  }) satisfies z.ZodType<CreateEssayUploadRequest>;

// Por usuário, mais restrito que o global: cada resposta autoriza guardar uma imagem no armazenamento.
// Valor inicial a calibrar no teste de carga.
const uploadRateLimit = { rateLimit: { max: 30, timeWindow: '1 minute' } };

/** Endpoint síncrono fora do modelo de comandos: devolve a autorização de envio, não 202. */
export function registerEssayUploadRoutes(
  app: FastifyInstance,
  createEssayUpload: ReturnType<typeof makeCreateEssayUploadHandler>,
  limits: EssayUploadLimits,
) {
  const schema = requestSchema(limits);
  app.post('/essay-uploads', { config: uploadRateLimit }, (request) => createEssayUpload(request.userId, parseInput(schema, request.body)));
}
