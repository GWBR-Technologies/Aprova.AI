import { randomUUID } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { makeSubmitEssayHandler } from '../../src/application/commands/submit-essay.handler.ts';
import {
  CommandIdConflict,
  ConsentRequired,
  EssayPagesMissing,
  EssayQuotaExceeded,
  EssaySubmissionLimitReached,
  InvalidCommand,
  PremiumRequired,
} from '../../src/application/errors.ts';
import { EssayImagesUnavailable } from '../../src/application/ports/essay-image.port.ts';
import { jpeg, memoryEssayImages } from '../support/essay-images.ts';
import { memoryStore, TEST_ESSAY_RULES } from '../support/memory-store.ts';

function setup(at = '2026-10-31T12:00:00Z') {
  let now = new Date(at);
  const store = memoryStore(() => now);
  const storage = memoryEssayImages();
  store.acceptAi('user-1');
  const themeId = store.addTheme();
  const submit = makeSubmitEssayHandler({
    uow: store.uow,
    images: storage.images,
    now: () => now,
    newId: randomUUID,
    rules: TEST_ESSAY_RULES,
    maxImageBytes: 100,
  });
  /** Comando de uma redação cujas páginas já foram enviadas pelo app. */
  const command = ({ essayId = randomUUID() as string, pageCount = 1, theme = themeId } = {}) => {
    storage.upload('user-1', essayId, pageCount);
    return { commandId: randomUUID() as string, issuedAt: now.toISOString(), payload: { essayId, themeId: theme, pageCount } };
  };
  const nothingSaved = () => {
    expect(store.state.essays.size).toBe(0);
    expect(store.state.outbox).toHaveLength(0);
    expect(store.state.commandLog.size).toBe(0);
    expect(store.state.quota.get('user-1|2026-10') ?? 0).toBe(0);
  };
  return { store, storage, submit, command, themeId, nothingSaved, setNow: (iso: string) => (now = new Date(iso)) };
}

describe('SubmitEssay', () => {
  it('recusa quem não é Premium sem gravar nada, antes de olhar as páginas', async () => {
    const { storage, submit, command, nothingSaved } = setup();
    const cmd = command();
    storage.objects.clear();
    await expect(submit('user-1', cmd)).rejects.toBeInstanceOf(PremiumRequired);
    nothingSaved();
  });

  it.each([0, 4])('aceita Premium com %i usos e duas páginas, e consome 1 da cota', async (used) => {
    const { store, submit, command, themeId } = setup();
    store.setPlan('user-1', 'PREMIUM');
    if (used > 0) store.state.quota.set('user-1|2026-10', used);
    const cmd = command({ pageCount: 2 });

    const result = await submit('user-1', cmd);

    expect(result).toEqual({ accepted: { commandId: cmd.commandId, status: 'accepted', receivedAt: '2026-10-31T12:00:00.000Z' }, replayed: false });
    expect(store.state.quota.get('user-1|2026-10')).toBe(used + 1);
    expect(store.state.essays.get(cmd.payload.essayId)).toMatchObject({
      status: 'processing',
      version: 1,
      quotaPeriod: '2026-10',
      themeId,
      themeVersion: 1,
      pageCount: 2,
      text: null,
    });
    expect(store.state.outbox).toHaveLength(1);
    expect(store.state.outbox[0]?.message).toMatchObject({
      type: 'EssaySubmitted',
      aggregateId: cmd.payload.essayId,
      aggregateVersion: 1,
      correlationId: cmd.commandId,
      causationId: cmd.commandId,
      payload: { essayId: cmd.payload.essayId, userId: 'user-1' },
    });
  });

  it('recusa Premium com 5 usos informando limite, uso e renovação', async () => {
    const { store, submit, command } = setup();
    store.setPlan('user-1', 'PREMIUM');
    store.state.quota.set('user-1|2026-10', 5);

    const error = await submit('user-1', command()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(EssayQuotaExceeded);
    expect(error instanceof EssayQuotaExceeded && error.details).toEqual({ limit: 5, used: 5, resetsAt: '2026-11-01T03:00:00.000Z' });
    expect(store.state.essays.size).toBe(0);
  });

  it('página não enviada, vazia ou acima do tamanho: informa quais faltam e não grava nada', async () => {
    const { store, storage, submit, command, nothingSaved } = setup();
    store.setPlan('user-1', 'PREMIUM');
    const cmd = command({ pageCount: 4 });
    const page = (n: number) => ({ userId: 'user-1', essayId: cmd.payload.essayId, page: n });
    storage.objects.delete(`essays/user-1/${cmd.payload.essayId}/2`);
    storage.put(page(3), new Uint8Array(0));
    storage.put(page(4), new Uint8Array(101));

    const error = await submit('user-1', cmd).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(EssayPagesMissing);
    expect(error instanceof EssayPagesMissing && error.details).toEqual({ missingPages: [2, 3, 4] });
    nothingSaved();
  });

  it('não aceita páginas enviadas por outro usuário com o mesmo essayId', async () => {
    const { store, storage, submit, command } = setup();
    store.setPlan('user-1', 'PREMIUM');
    const cmd = command();
    storage.objects.clear();
    storage.put({ userId: 'user-2', essayId: cmd.payload.essayId, page: 1 }, jpeg());

    await expect(submit('user-1', cmd)).rejects.toBeInstanceOf(EssayPagesMissing);
  });

  it('armazenamento fora do ar: falha sem gravar nada, e o reenvio é aceito', async () => {
    const { store, storage, submit, command, nothingSaved } = setup();
    store.setPlan('user-1', 'PREMIUM');
    const cmd = command();
    storage.setDown(true);
    await expect(submit('user-1', cmd)).rejects.toBeInstanceOf(EssayImagesUnavailable);
    nothingSaved();

    storage.setDown(false);
    await expect(submit('user-1', cmd)).resolves.toMatchObject({ replayed: false });
  });

  it('recusa tema inexistente ou retirado do ar sem consumir a cota', async () => {
    const { store, submit, command, nothingSaved } = setup();
    store.setPlan('user-1', 'PREMIUM');
    for (const theme of [randomUUID(), store.addTheme('withdrawn')]) {
      await expect(submit('user-1', command({ theme }))).rejects.toBeInstanceOf(InvalidCommand);
    }
    nothingSaved();
  });

  it('recusa tema de vestibular sem rubrica de correção sem consumir a cota', async () => {
    const { store, submit, command, themeId, nothingSaved } = setup();
    store.setPlan('user-1', 'PREMIUM');
    store.state.content.essayThemes.get(themeId)!.exam = 'fuvest';
    await expect(submit('user-1', command())).rejects.toBeInstanceOf(InvalidCommand);
    nothingSaved();
  });

  it('reenvio do mesmo commandId devolve o 202 original com as fotos já apagadas e sem Premium', async () => {
    const { store, storage, submit, command } = setup();
    store.setPlan('user-1', 'PREMIUM');
    const cmd = command();
    const first = await submit('user-1', cmd);
    store.setPlan('user-1', 'FREE');
    storage.objects.clear();
    storage.setDown(true);

    const replay = await submit('user-1', cmd);

    expect(replay).toEqual({ accepted: first.accepted, replayed: true });
    expect(store.state.quota.get('user-1|2026-10')).toBe(1);
    expect(store.state.outbox).toHaveLength(1);
  });

  it('mesmo commandId com outro payload responde conflito', async () => {
    const { store, submit, command } = setup();
    store.setPlan('user-1', 'PREMIUM');
    const cmd = command();
    await submit('user-1', cmd);
    await expect(submit('user-1', { ...command(), commandId: cmd.commandId })).rejects.toBeInstanceOf(CommandIdConflict);
  });

  it('limita os envios em 24 horas, mesmo com cota', async () => {
    const { store, submit, command, setNow } = setup();
    store.setPlan('user-1', 'PREMIUM');
    for (let i = 0; i < 10; i += 1) {
      const cmd = command();
      await submit('user-1', cmd);
      // Corrigidas em outro mês da cota: só a janela de 24 horas as alcança.
      Object.assign(store.state.essays.get(cmd.payload.essayId)!, { status: 'completed', quotaPeriod: '2026-09' });
      store.state.quota.set('user-1|2026-10', 0);
    }

    const error = await submit('user-1', command()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(EssaySubmissionLimitReached);
    expect(error instanceof EssaySubmissionLimitReached && error.details).toEqual({ dailyLimit: 10 });
    expect(store.state.quota.get('user-1|2026-10')).toBe(0);

    setNow('2026-11-01T12:00:01Z');
    await expect(submit('user-1', command())).resolves.toMatchObject({ replayed: false });
  });

  it('limita a 10 por mês os envios que devolveram a cota', async () => {
    const { store, submit, command, setNow } = setup('2026-10-10T12:00:00Z');
    store.setPlan('user-1', 'PREMIUM');
    for (let i = 0; i < 10; i += 1) {
      setNow(`2026-10-${10 + i}T12:00:00Z`);
      const cmd = command();
      await submit('user-1', cmd);
      await store.uow.run(async (tx) => {
        await tx.essays.fail(cmd.payload.essayId, 'IMAGE_UNREADABLE', new Date());
        await tx.essayQuota.release('user-1', '2026-10');
      });
    }

    setNow('2026-10-25T12:00:00Z');
    const error = await submit('user-1', command()).catch((e: unknown) => e);
    expect(error instanceof EssaySubmissionLimitReached && error.details).toEqual({ failedLimit: 10, resetsAt: '2026-11-01T03:00:00.000Z' });
    expect(store.state.quota.get('user-1|2026-10')).toBe(0);

    setNow('2026-11-01T03:00:00Z');
    await expect(submit('user-1', command())).resolves.toMatchObject({ replayed: false });
  });

  it('conta no teto do mês os envios ainda em processamento', async () => {
    const { store, submit, command } = setup();
    store.setPlan('user-1', 'PREMIUM');
    for (let i = 0; i < 7; i += 1) {
      const cmd = command();
      await submit('user-1', cmd);
      Object.assign(store.state.essays.get(cmd.payload.essayId)!, { status: 'failed', quotaRefunded: true, createdAt: new Date('2026-10-01T12:00:00Z') });
      store.state.quota.set('user-1|2026-10', 0);
    }
    for (let i = 0; i < 3; i += 1) await submit('user-1', command());
    await expect(submit('user-1', command())).rejects.toBeInstanceOf(EssaySubmissionLimitReached);
    expect(store.state.quota.get('user-1|2026-10')).toBe(3);
  });

  it('exige aceite vigente da versão atual do consentimento, sem gravar nem reservar nada', async () => {
    const { store, submit, command, nothingSaved } = setup();
    store.setPlan('user-1', 'PREMIUM');

    store.state.consents.length = 0;
    await expect(submit('user-1', command())).rejects.toBeInstanceOf(ConsentRequired);
    store.acceptAi('user-1', 'versao-antiga');
    await expect(submit('user-1', command())).rejects.toBeInstanceOf(ConsentRequired);
    store.acceptAi('user-1');
    store.acceptAi('user-1', undefined, false);
    await expect(submit('user-1', command())).rejects.toBeInstanceOf(ConsentRequired);
    nothingSaved();

    store.acceptAi('user-1');
    await expect(submit('user-1', command())).resolves.toMatchObject({ replayed: false });
  });

  it('conta a cota no mês de São Paulo na virada de 31/10 para 01/11', async () => {
    const { store, submit, command, setNow } = setup('2026-11-01T02:59:00Z');
    store.setPlan('user-1', 'PREMIUM');
    store.state.quota.set('user-1|2026-10', 4);

    await submit('user-1', command());
    setNow('2026-11-01T03:00:00Z');
    await submit('user-1', command());

    expect(store.state.quota.get('user-1|2026-10')).toBe(5);
    expect(store.state.quota.get('user-1|2026-11')).toBe(1);
  });

  it('recusa essayId já usado por outro comando e devolve a cota reservada', async () => {
    const { store, submit, command } = setup();
    store.setPlan('user-1', 'PREMIUM');
    const essayId = randomUUID();
    await submit('user-1', command({ essayId }));

    await expect(submit('user-1', command({ essayId }))).rejects.toBeInstanceOf(InvalidCommand);
    expect(store.state.quota.get('user-1|2026-10')).toBe(1);
  });
});
