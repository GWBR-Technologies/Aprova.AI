import type { CommandEnvelope } from '@contracts/commands/command-envelope';
import type { ErrorCode } from '@contracts/api-error';

import { sendEssay, type EssayDeliveryDeps, type EssayDraft } from './essay-submission';
import { ApiRequestError, DeliveryRefused } from '../api/errors';

const envelope: CommandEnvelope<EssayDraft> = {
  commandId: 'c1',
  issuedAt: '2026-12-27T12:00:00.000Z',
  payload: { essayId: 'e1', themeId: 't1', pageCount: 2, photos: ['file:///cache/a.jpg', 'file:///cache/b.jpg'] },
};

const sizes: Record<string, number> = { 'file:///cache/a.jpg': 1200, 'file:///cache/b.jpg': 3400 };
const ticket = { url: 'https://armazenamento.example/envio', fields: { key: 'k' }, expiresAt: '2026-12-27T12:10:00.000Z' };
const accepted = { commandId: 'c1', status: 'accepted', receivedAt: '2026-12-27T12:00:01.000Z' };

function apiError(status: number, code: ErrorCode, details?: Record<string, unknown>) {
  return new ApiRequestError({ kind: 'http', status, apiError: { code, message: 'x', correlationId: 'c1', details } });
}

function setup(answers: { upload?: () => unknown; submit?: () => unknown } = {}) {
  const calls: [string, unknown][] = [];
  const post = jest.fn(async (path: string, body: unknown) => {
    calls.push([path, body]);
    return path === '/v1/essay-uploads' ? (answers.upload?.() ?? ticket) : (answers.submit?.() ?? accepted);
  });
  const upload = jest.fn(async () => undefined);
  const deps: EssayDeliveryDeps = {
    post: post as unknown as EssayDeliveryDeps['post'],
    fileSize: async (uri) => sizes[uri] ?? null,
    upload,
  };
  return { deps, calls, upload };
}

const fail = (error: unknown) => () => {
  throw error;
};

describe('sendEssay', () => {
  it('envia cada página com o tamanho exato e depois o comando, sem as fotos', async () => {
    const { deps, calls, upload } = setup();

    await expect(sendEssay(envelope, deps)).resolves.toEqual(accepted);

    expect(calls).toEqual([
      ['/v1/essay-uploads', { essayId: 'e1', page: 1, sizeBytes: 1200 }],
      ['/v1/essay-uploads', { essayId: 'e1', page: 2, sizeBytes: 3400 }],
      [
        '/v1/commands/submit-essay',
        { commandId: 'c1', issuedAt: envelope.issuedAt, payload: { essayId: 'e1', themeId: 't1', pageCount: 2 } },
      ],
    ]);
    expect(upload).toHaveBeenNthCalledWith(1, ticket, { uri: 'file:///cache/a.jpg', name: 'pagina-1.jpg' });
    expect(upload).toHaveBeenNthCalledWith(2, ticket, { uri: 'file:///cache/b.jpg', name: 'pagina-2.jpg' });
  });

  it('para quando a foto sumiu do aparelho', async () => {
    const { deps, calls } = setup();
    const lost = { ...envelope, payload: { ...envelope.payload, photos: ['file:///cache/apagada.jpg'] } };

    await expect(sendEssay(lost, deps)).rejects.toMatchObject({ code: 'PHOTO_MISSING' });
    expect(calls).toEqual([]);
  });

  it('com o 202 perdido, a recusa do envio da página não impede o comando de confirmar', async () => {
    const { deps, upload } = setup({ upload: fail(apiError(400, 'VALIDATION_FAILED')) });

    await expect(sendEssay(envelope, deps)).resolves.toEqual(accepted);
    expect(upload).not.toHaveBeenCalled();
  });

  it('devolve a recusa da página quando o comando também não passa', async () => {
    const refusal = apiError(400, 'VALIDATION_FAILED');
    const { deps } = setup({ upload: fail(refusal), submit: fail(apiError(409, 'ESSAY_PAGES_MISSING')) });

    await expect(sendEssay(envelope, deps)).rejects.toBe(refusal);
  });

  it('tenta de novo quando o servidor não encontra uma página', async () => {
    const { deps } = setup({ submit: fail(apiError(409, 'ESSAY_PAGES_MISSING', { missingPages: [2] })) });

    await expect(sendEssay(envelope, deps)).rejects.toMatchObject({ status: 503, retryable: true });
  });

  it('não envia foto sem o aceite: a recusa volta como veio', async () => {
    const refusal = apiError(403, 'CONSENT_REQUIRED');
    const { deps, upload, calls } = setup({ upload: fail(refusal) });

    await expect(sendEssay(envelope, deps)).rejects.toBe(refusal);
    expect(upload).not.toHaveBeenCalled();
    expect(calls).toHaveLength(1);
  });

  it.each([
    [{ dailyLimit: 10 }, 'ESSAY_DAILY_LIMIT'],
    [{ failedLimit: 10, resetsAt: '2027-01-01T03:00:00.000Z' }, 'ESSAY_FAILED_LIMIT'],
  ])('não repete sozinho quando o limite de envios foi atingido (%o)', async (details, code) => {
    const { deps } = setup({ submit: fail(apiError(429, 'RATE_LIMITED', details)) });

    const error = await sendEssay(envelope, deps).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(DeliveryRefused);
    expect(error).toMatchObject({ code });
  });

  it('armazenamento indisponível fica para depois', async () => {
    const refusal = apiError(503, 'SERVICE_UNAVAILABLE');
    const { deps } = setup({ upload: fail(refusal) });

    await expect(sendEssay(envelope, deps)).rejects.toBe(refusal);
  });
});
