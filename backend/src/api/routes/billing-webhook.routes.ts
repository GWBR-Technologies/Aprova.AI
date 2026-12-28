import { createHash } from 'node:crypto';

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { makeReceiveBillingNoticeHandler } from '../../application/billing/receive-billing-notice.handler.ts';
import { Unauthenticated } from '../../application/errors.ts';
import { parseInput } from '../errors.ts';

export type BillingWebhook = {
  /** Confere o cabeçalho Authorization configurado no provedor. */
  isAuthorized: (header: string) => boolean;
  receiveNotice: ReturnType<typeof makeReceiveBillingNoticeHandler>;
};

const ids = z.array(z.string()).nullish();

// Só o que diz quais contas reler. O resto do aviso, inclusive a situação da assinatura, não é lido.
const noticeSchema = z.object({
  event: z.object({
    id: z.string().min(1).max(200),
    app_user_id: z.string().nullish(),
    original_app_user_id: z.string().nullish(),
    aliases: ids,
    transferred_from: ids,
    transferred_to: ids,
  }),
});

type Notice = z.infer<typeof noticeSchema>['event'];

/** O provedor não promete um UUID como identificador, e é um UUID que processed_events guarda. */
const noticeIdOf = ({ id }: Notice) => {
  const bytes = createHash('sha256').update(`revenuecat:${id}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x80; // versão 8: conteúdo definido por quem gera
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  return bytes.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
};

/** As contas do app são UUIDs. Os identificadores anônimos da biblioteca de compra ficam de fora. */
const userIdsOf = (e: Notice) =>
  [e.app_user_id, e.original_app_user_id, ...(e.aliases ?? []), ...(e.transferred_from ?? []), ...(e.transferred_to ?? [])].flatMap(
    (id) => z.uuid().safeParse(id).data?.toLowerCase() ?? [],
  );

/** Avisos do provedor de assinaturas, com credencial própria: o token do aluno não vale aqui. */
export function registerBillingWebhook(app: FastifyInstance, { isAuthorized, receiveNotice }: BillingWebhook) {
  app.addHook('onRequest', async (request) => {
    if (!isAuthorized(request.headers.authorization ?? '')) throw new Unauthenticated();
  });

  app.post('/billing', async (request, reply) => {
    const { event } = parseInput(noticeSchema, request.body);
    await receiveNotice({ noticeId: noticeIdOf(event), userIds: userIdsOf(event) });
    return reply.status(200).send();
  });
}
