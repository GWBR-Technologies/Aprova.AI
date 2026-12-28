import { randomUUID } from 'node:crypto';

import pino from 'pino';
import { describe, expect, it } from 'vitest';

import type { OutboxMessage } from '../../src/application/messages.ts';
import { PermanentPushError, type PushOutcome, type PushPort, TransientPushError } from '../../src/application/ports/push.port.ts';
import { PermanentFailure } from '../../src/application/ports/queue.port.ts';
import { makeNotificationsProcessor } from '../../src/workers/notifications/notifications.worker.ts';
import { exampleResult } from '../support/essay-ai.ts';
import { memoryStore } from '../support/memory-store.ts';

const now = () => new Date('2026-10-31T12:00:00Z');

/** Serviço de push falso: devolve os resultados na ordem combinada e guarda o que foi enviado. */
function setup(steps: (PushOutcome[] | Error)[] = [['sent']]) {
  const store = memoryStore(now);
  const sent: Parameters<PushPort['send']>[] = [];
  const logs: string[] = [];
  const push: PushPort = {
    async send(...args) {
      const step = steps[Math.min(sent.length, steps.length - 1)]!;
      sent.push(args);
      if (step instanceof Error) throw step;
      return step;
    },
  };
  const essayId = randomUUID();
  const message: OutboxMessage = {
    eventId: randomUUID(),
    type: 'EssayCorrected',
    version: 1,
    occurredAt: now().toISOString(),
    aggregateId: essayId,
    aggregateVersion: 2,
    correlationId: randomUUID(),
    causationId: randomUUID(),
    payload: { essayId, userId: 'user-1' },
  };
  store.state.essays.set(essayId, {
    id: essayId,
    userId: 'user-1',
    commandId: message.correlationId,
    themeId: null,
    themeVersion: null,
    pageCount: null,
    quotaRefunded: false,
    text: 'Texto da redação.',
    status: 'completed',
    quotaPeriod: '2026-10',
    version: 2,
    result: exampleResult,
    failureCode: null,
    promptVersion: 'teste-v1',
    model: 'falso',
    submittedAt: now(),
    createdAt: now(),
  });
  store.state.pushTokens.set('aparelho-1', 'user-1').set('aparelho-alheio', 'user-2');
  const process = makeNotificationsProcessor({
    uow: store.uow,
    push,
    logger: pino({ level: 'debug' }, { write: (line: string) => void logs.push(line) }),
    now,
    newId: randomUUID,
  });
  const deliver = (attemptsMade = 0, event: OutboxMessage = message) => process({ jobId: 'job-1', message: event, attemptsMade, maxAttempts: 5 });
  return { store, sent, logs, message, essayId, deliver };
}

describe('Worker de avisos', () => {
  it('avisa só os aparelhos do dono, só com identificadores, e uma única vez', async () => {
    const { sent, logs, message, essayId, deliver } = setup();
    await deliver();
    await deliver();

    expect(sent).toEqual([[['aparelho-1'], { type: 'EssayCorrected', aggregateId: essayId, correlationId: message.correlationId }]]);
    expect(logs.join()).not.toContain('aparelho-1');
  });

  it('atualiza a visão da redação antes de avisar', async () => {
    const { store, essayId, deliver } = setup();
    await deliver();
    expect(store.state.essayView.get(essayId)).toMatchObject({ status: 'completed', aggregateVersion: 2 });
  });

  it('não chama o serviço quando o usuário não tem aparelho registrado', async () => {
    const { store, sent, deliver } = setup();
    store.state.pushTokens.clear();
    await deliver();
    expect(sent).toHaveLength(0);
  });

  it('respeita quem desligou os avisos no perfil', async () => {
    const { store, sent, deliver } = setup();
    const setPreference = (pushEnabled: boolean) => store.uow.run((tx) => tx.studyProfiles.merge('user-1', { pushEnabled }, { answeredAt: now(), now: now() }));
    await setPreference(false);
    await deliver();
    expect(sent).toHaveLength(0);

    await setPreference(true);
    await deliver();
    expect(sent).toHaveLength(1);
  });

  it('remove o token inválido sem falhar o job', async () => {
    const { store, deliver } = setup([['invalid-token', 'sent']]);
    store.state.pushTokens.set('aparelho-2', 'user-1');
    await deliver();
    expect([...store.state.pushTokens.keys()]).toEqual(['aparelho-alheio', 'aparelho-2']);
  });

  it('repete a falha transitória e o limite de taxa até conseguir', async () => {
    const { store, sent, deliver } = setup([new TransientPushError('Push: status 503'), ['retry'], ['sent']]);
    await expect(deliver(0)).rejects.toBeInstanceOf(TransientPushError);
    await expect(deliver(1)).rejects.toBeInstanceOf(TransientPushError);
    await deliver(2);

    expect(sent).toHaveLength(3);
    expect(store.state.outbox).toHaveLength(0);
  });

  it.each([
    ['requisição recusada', new PermanentPushError('Push: requisição recusada com status 400'), 0],
    ['aviso recusado', ['rejected'] as PushOutcome[], 0],
    ['tentativas esgotadas', new TransientPushError('Push: status 503'), 4],
  ])('%s: encerra o job e copia o evento uma vez para a dead-letter', async (_name, step, attemptsMade) => {
    const { store, message, deliver } = setup([step]);
    await expect(deliver(attemptsMade)).rejects.toBeInstanceOf(PermanentFailure);
    await deliver(attemptsMade);

    expect(store.state.outbox.map((r) => r.message)).toMatchObject([
      { type: 'MessageDeadLettered', payload: { queue: 'notifications', attempts: attemptsMade + 1, original: { eventId: message.eventId } } },
    ]);
  });

  it('recusa evento que não gera aviso', async () => {
    const { message, sent, deliver } = setup();
    const submitted = { ...message, type: 'EssaySubmitted' } as OutboxMessage;
    await expect(deliver(0, submitted)).rejects.toBeInstanceOf(PermanentFailure);
    expect(sent).toHaveLength(0);
  });
});
