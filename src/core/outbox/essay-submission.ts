import type { CommandAccepted, CommandEnvelope } from '@contracts/commands/command-envelope';
import type { SubmitEssayPayload } from '@contracts/commands/submit-essay.command';
import type { CreateEssayUploadRequest, EssayUploadTicket } from '@contracts/uploads/essay-upload';

import { ApiRequestError, DeliveryRefused } from '../api/errors';

/** O que o outbox guarda de um envio: o comando e as fotos do aparelho, na ordem das páginas. */
export type EssayDraft = SubmitEssayPayload & { photos: string[] };

export type EssayDeliveryDeps = {
  post: <T>(path: string, body: unknown) => Promise<T>;
  fileSize: (uri: string) => Promise<number | null>;
  upload: (ticket: EssayUploadTicket, file: { uri: string; name: string }) => Promise<void>;
};

const codeOf = (error: unknown) => (error instanceof ApiRequestError ? error.apiError?.code : undefined);

/** Os limites de envio chegam como 429, mas repetir em seguida não adianta. */
function asLimit(error: unknown): unknown {
  if (!(error instanceof ApiRequestError) || codeOf(error) !== 'RATE_LIMITED') return error;
  const details = error.apiError?.details;
  if (details && 'dailyLimit' in details) return new DeliveryRefused('ESSAY_DAILY_LIMIT');
  if (details && 'failedLimit' in details) return new DeliveryRefused('ESSAY_FAILED_LIMIT');
  return error;
}

async function uploadPages(essayId: string, photos: string[], deps: EssayDeliveryDeps) {
  for (const [index, uri] of photos.entries()) {
    const sizeBytes = await deps.fileSize(uri);
    if (sizeBytes === null) throw new DeliveryRefused('PHOTO_MISSING');
    const request: CreateEssayUploadRequest = { essayId, page: index + 1, sizeBytes };
    const ticket = await deps.post<EssayUploadTicket>('/v1/essay-uploads', request);
    await deps.upload(ticket, { uri, name: `pagina-${index + 1}.jpg` });
  }
}

/**
 * Envia as páginas e só então o comando. Repetir tudo é seguro: a página sobrescreve a anterior e o
 * comando leva o mesmo `commandId`.
 */
export async function sendEssay(envelope: CommandEnvelope<EssayDraft>, deps: EssayDeliveryDeps): Promise<CommandAccepted> {
  const { photos, ...payload } = envelope.payload;
  let refused: unknown = null;
  try {
    await uploadPages(payload.essayId, photos, deps);
  } catch (error) {
    // Pode ser "redação já enviada", com o 202 perdido: o comando, com o mesmo id, tira a dúvida.
    if (codeOf(error) !== 'VALIDATION_FAILED') throw asLimit(error);
    refused = error;
  }

  try {
    return await deps.post<CommandAccepted>('/v1/commands/submit-essay', { ...envelope, payload });
  } catch (error) {
    if (codeOf(error) !== 'ESSAY_PAGES_MISSING') throw asLimit(error);
    if (refused) throw refused;
    // Alguma página não chegou: a próxima tentativa envia todas de novo.
    throw new ApiRequestError({ kind: 'http', status: 503 });
  }
}
