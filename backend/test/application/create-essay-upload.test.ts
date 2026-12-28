import { randomUUID } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { makeCreateEssayUploadHandler } from '../../src/application/commands/create-essay-upload.handler.ts';
import { makeSubmitEssayHandler } from '../../src/application/commands/submit-essay.handler.ts';
import { ConsentRequired, EssayQuotaExceeded, InvalidCommand, PremiumRequired } from '../../src/application/errors.ts';
import { memoryEssayImages } from '../support/essay-images.ts';
import { memoryStore, TEST_ESSAY_RULES } from '../support/memory-store.ts';

const now = new Date('2026-10-31T12:00:00Z');

function setup() {
  const store = memoryStore(() => now);
  const storage = memoryEssayImages();
  for (const user of ['user-1', 'user-2']) store.acceptAi(user);
  const base = { uow: store.uow, images: storage.images, now: () => now, rules: TEST_ESSAY_RULES };
  const createUpload = makeCreateEssayUploadHandler({ ...base, ttlMs: 600_000 });
  const submit = makeSubmitEssayHandler({ ...base, newId: randomUUID, maxImageBytes: 100 });
  return { store, storage, createUpload, submit };
}

describe('envio de página', () => {
  it('assina só a página do próprio usuário, com o tamanho informado e validade de 10 minutos, sem reservar cota', async () => {
    const { store, storage, createUpload } = setup();
    store.setPlan('user-1', 'PREMIUM');
    const essayId = randomUUID();

    const ticket = await createUpload('user-1', { essayId, page: 2, sizeBytes: 50 });

    const expiresAt = new Date('2026-10-31T12:10:00Z');
    expect(ticket).toEqual({ url: expect.any(String), fields: expect.any(Object), expiresAt: expiresAt.toISOString() });
    expect(storage.signed).toEqual([{ page: { userId: 'user-1', essayId, page: 2 }, sizeBytes: 50, expiresAt }]);
    expect(store.state.quota.size).toBe(0);
    expect(store.state.essays.size).toBe(0);
  });

  it('não assina nada sem Premium, sem consentimento para a IA ou com as 5 correções usadas', async () => {
    const { store, storage, createUpload } = setup();
    const request = { essayId: randomUUID(), page: 1, sizeBytes: 50 };
    await expect(createUpload('user-1', request)).rejects.toBeInstanceOf(PremiumRequired);
    store.setPlan('user-1', 'PREMIUM');
    store.acceptAi('user-1', undefined, false);
    await expect(createUpload('user-1', request)).rejects.toBeInstanceOf(ConsentRequired);
    store.acceptAi('user-1');
    store.state.quota.set('user-1|2026-10', 5);
    await expect(createUpload('user-1', request)).rejects.toBeInstanceOf(EssayQuotaExceeded);
    expect(storage.signed).toEqual([]);
  });

  it('recusa página de redação já enviada, e outro usuário com o mesmo essayId só alcança o próprio prefixo', async () => {
    const { store, storage, createUpload, submit } = setup();
    store.setPlan('user-1', 'PREMIUM');
    store.setPlan('user-2', 'PREMIUM');
    const essayId = randomUUID();
    storage.upload('user-1', essayId);
    await submit('user-1', { commandId: randomUUID(), issuedAt: now.toISOString(), payload: { essayId, themeId: store.addTheme(), pageCount: 1 } });

    await expect(createUpload('user-1', { essayId, page: 1, sizeBytes: 50 })).rejects.toBeInstanceOf(InvalidCommand);
    await createUpload('user-2', { essayId, page: 1, sizeBytes: 50 });
    expect(storage.signed.map((s) => s.page.userId)).toEqual(['user-2']);
  });
});
