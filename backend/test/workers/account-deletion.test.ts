import { randomUUID } from 'node:crypto';

import pino from 'pino';
import { describe, expect, it } from 'vitest';

import { makeRequestAccountDeletionHandler } from '../../src/application/commands/request-account-deletion.handler.ts';
import { makeSubmitEssayHandler } from '../../src/application/commands/submit-essay.handler.ts';
import { EssayImagesUnavailable } from '../../src/application/ports/essay-image.port.ts';
import { PermanentFailure } from '../../src/application/ports/queue.port.ts';
import { unconfiguredAccessRevocation } from '../../src/infrastructure/auth/unconfigured.access-revocation.adapter.ts';
import { makeAccountDeletionProcessor } from '../../src/workers/account-deletion/account-deletion.worker.ts';
import { makeEssayCorrectionProcessor } from '../../src/workers/essay-correction/essay-correction.worker.ts';
import { makeProjectionsProcessor } from '../../src/workers/projections/projections.worker.ts';
import { deletionCommand, deliveryOf, fakeRevocation } from '../support/account-deletion.ts';
import { fakeEssayAi, testCorrection, testTranscription } from '../support/essay-ai.ts';
import { memoryEssayImages } from '../support/essay-images.ts';
import { fakeSubscriptionProvider } from '../support/subscription-provider.ts';
import { memoryStore, TEST_ESSAY_RULES } from '../support/memory-store.ts';

const NOW = new Date('2026-10-31T12:00:00Z');
const logger = pino({ level: 'silent' });

async function setup(revocation = fakeRevocation()) {
  const store = memoryStore(() => NOW);
  const storage = memoryEssayImages();
  const subscriptions = fakeSubscriptionProvider(() => NOW);
  const deps = { uow: store.uow, images: storage.images, subscriptions, logger, now: () => NOW, newId: randomUUID };
  const userId = await store.uow.run((tx) => tx.users.findOrCreate('apple', 'aluno'));
  store.setPlan(userId, 'PREMIUM');
  store.acceptAi(userId);

  const submitEssay = async () => {
    const essayId = randomUUID();
    storage.upload(userId, essayId);
    const submit = makeSubmitEssayHandler({ ...deps, rules: TEST_ESSAY_RULES, maxImageBytes: 100 });
    await submit(userId, { commandId: randomUUID(), issuedAt: NOW.toISOString(), payload: { essayId, themeId: store.addTheme(), pageCount: 1 } });
    return store.state.outbox.at(-1)!.message;
  };
  const requestDeletion = async (appleAuthorizationCode?: string) => {
    await makeRequestAccountDeletionHandler({ ...deps, logger, revocation: null })(userId, deletionCommand(randomUUID(), { appleAuthorizationCode }));
    return store.state.outbox.at(-1)!.message;
  };
  const process = makeAccountDeletionProcessor({ ...deps, revocation: revocation.port });
  return { store, storage, subscriptions, deps, userId, revocation, submitEssay, requestDeletion, process };
}

const deadLetters = (store: ReturnType<typeof memoryStore>) => store.state.outbox.filter((r) => r.message.type === 'MessageDeadLettered');

describe('Worker account-deletion', () => {
  it('revoga o acesso, apaga fotos e dados, conclui o registro e publica AccountDeleted', async () => {
    const { store, storage, userId, revocation, submitEssay, requestDeletion, process } = await setup();
    await submitEssay();
    const message = await requestDeletion('codigo');

    await process(deliveryOf(message));

    expect(revocation.revoked).toEqual(['token-de-codigo']);
    expect(storage.objects.size).toBe(0);
    expect(store.state.users.size).toBe(0);
    expect(store.state.essays.size).toBe(0);
    expect(store.state.deletions.get(userId)).toMatchObject({ completedAt: NOW, revocation: null });
    expect(store.state.outbox.at(-1)!.message).toMatchObject({ type: 'AccountDeleted', aggregateVersion: 2, causationId: message.eventId, payload: { userId } });

    const before = store.state;
    await process(deliveryOf(message));
    expect(store.state).toEqual(before);
  });

  it('interrompida no armazenamento, mantém os dados e conclui na tentativa seguinte', async () => {
    const { store, storage, userId, submitEssay, requestDeletion, process } = await setup();
    await submitEssay();
    const message = await requestDeletion();
    storage.setDown(true);
    await expect(process(deliveryOf(message))).rejects.toBeInstanceOf(EssayImagesUnavailable);
    expect(store.state.essays.size).toBe(1);
    expect(store.state.deletions.get(userId)?.completedAt).toBeNull();

    storage.setDown(false);
    await process(deliveryOf(message, 1));
    expect(store.state.users.size).toBe(0);
    expect(store.state.deletions.get(userId)?.completedAt).toEqual(NOW);
  });

  it('apaga o cliente no provedor de assinaturas antes dos dados, e tenta de novo se ele estiver fora do ar', async () => {
    const { store, subscriptions, userId, requestDeletion, process } = await setup();
    const message = await requestDeletion();
    subscriptions.fail(true);
    await expect(process(deliveryOf(message))).rejects.toThrow('Provedor fora do ar');
    expect(store.state.users.size).toBe(1);

    subscriptions.fail(false);
    await process(deliveryOf(message, 1));
    expect(subscriptions.deleted).toEqual([userId]);
    expect(store.state.users.size).toBe(0);
  });

  it('uma falha ao revogar não segura o apagamento, e a nova tentativa usa o token já obtido', async () => {
    const { store, userId, revocation, requestDeletion, process } = await setup();
    const message = await requestDeletion('codigo');
    revocation.setDown(true);
    await expect(process(deliveryOf(message))).rejects.toThrow('Provedor fora do ar');
    expect(store.state.users.size).toBe(0);
    expect(store.state.deletions.get(userId)).toMatchObject({ completedAt: NOW, revocation: { token: 'token-de-codigo' } });

    revocation.setDown(false);
    await process(deliveryOf(message, 1));
    expect(revocation.usedCodes).toEqual(['codigo']);
    expect(revocation.revoked).toEqual(['token-de-codigo']);
    expect(store.state.deletions.get(userId)?.revocation).toBeNull();
    expect(store.state.outbox.filter((r) => r.message.type === 'AccountDeleted')).toHaveLength(1);
  });

  it('sem a chave da Apple, a conta é excluída e o código é descartado', async () => {
    const { store, userId, requestDeletion, deps } = await setup();
    const message = await requestDeletion('codigo');
    await makeAccountDeletionProcessor({ ...deps, revocation: unconfiguredAccessRevocation() })(deliveryOf(message));
    expect(store.state.deletions.get(userId)).toMatchObject({ completedAt: NOW, revocation: null });
  });

  it('a falha final vai uma única vez para a dead-letter, e o pedido parado volta à publicação', async () => {
    const { store, storage, requestDeletion, process } = await setup();
    const message = await requestDeletion();
    storage.setDown(true);
    for (let i = 0; i < 2; i += 1) await expect(process(deliveryOf(message, 4))).rejects.toBeInstanceOf(EssayImagesUnavailable);
    expect(deadLetters(store)).toHaveLength(1);

    const requeue = () => store.uow.run((tx) => tx.outbox.requeueStalled(new Date(NOW.getTime() + 1)));
    const publish = () => store.uow.run((tx) => tx.outbox.markPublished(store.state.outbox.map((r) => r.id), NOW));
    await publish();
    expect(await requeue()).toBe(1);

    storage.setDown(false);
    await process(deliveryOf(message));
    await publish();
    expect(await requeue()).toBe(0);
  });

  it('uma correção em andamento termina sem gravar nada do aluno', async () => {
    const { store, deps, submitEssay, requestDeletion, process } = await setup();
    const submitted = await submitEssay();
    const ai = fakeEssayAi();
    const correct = makeEssayCorrectionProcessor({
      ...deps,
      ai: {
        transcribeEssay: (...args) => ai.transcribeEssay(...args),
        // A conta é excluída enquanto a IA responde.
        async correctEssay(...args) {
          await process(deliveryOf(await requestDeletion()));
          return ai.correctEssay(...args);
        },
      },
      correction: testCorrection,
      transcription: testTranscription,
      prices: { inputPerM: 1, cachedInputPerM: 1, outputPerM: 1 },
      timeoutMs: 1_000,
      maxInvalidOutputAttempts: 2,
    });

    await correct(deliveryOf(submitted));

    expect(store.state.essays.size).toBe(0);
    expect(store.state.quota.size).toBe(0);
    expect(store.state.outbox.map((r) => r.message.type)).toEqual(['AccountDeletionRequested', 'AccountDeleted']);
    // As duas chamadas foram cobradas: o custo fica, sem a redação.
    expect(store.state.aiUsage.map((u) => u.essayId)).toEqual([null, null]);
  });

  it('uma redação na fila de uma conta em exclusão não é enviada à IA', async () => {
    const { store, storage, deps, submitEssay, requestDeletion } = await setup();
    const submitted = await submitEssay();
    await requestDeletion();
    let calls = 0;
    const called = async (): Promise<never> => {
      calls += 1;
      throw new Error('A IA não deveria ser chamada');
    };
    const correct = makeEssayCorrectionProcessor({
      ...deps,
      ai: { transcribeEssay: called, correctEssay: called },
      correction: testCorrection,
      transcription: testTranscription,
      prices: { inputPerM: 1, cachedInputPerM: 1, outputPerM: 1 },
      timeoutMs: 1_000,
      maxInvalidOutputAttempts: 2,
    });

    await correct(deliveryOf(submitted));

    expect(calls).toBe(0);
    expect(store.state.essays.get(submitted.aggregateId)).toMatchObject({ status: 'failed', failureCode: 'CONSENT_REVOKED', text: null });
    expect(storage.objects.size).toBe(0);
  });

  it('AccountDeleted apaga a projeção que uma tarefa atrasada tenha regravado', async () => {
    const { store, userId, submitEssay, requestDeletion, process } = await setup();
    const submitted = await submitEssay();
    const project = makeProjectionsProcessor({ uow: store.uow, logger });
    await project(deliveryOf(submitted));
    const late = store.state.essayView.get(submitted.aggregateId)!;
    await process(deliveryOf(await requestDeletion()));
    await store.uow.run((tx) => tx.readModels.upsertEssayView(late));

    await project(deliveryOf(store.state.outbox.at(-1)!.message));
    expect([...store.state.essayView.values()].filter((v) => v.userId === userId)).toEqual([]);
  });

  it('recusa um evento de outro tipo', async () => {
    const { submitEssay, process } = await setup();
    await expect(process(deliveryOf(await submitEssay()))).rejects.toBeInstanceOf(PermanentFailure);
  });
});
