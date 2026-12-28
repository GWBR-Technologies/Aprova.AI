import { DatabaseSync } from 'node:sqlite';

import type { CommandAccepted, CommandEnvelope } from '@contracts/commands/command-envelope';

import { backoffDelayMs, createOutbox, OUTBOX_SCHEMA, type OutboxDb, type OutboxState } from './outbox';
import { ApiRequestError, DeliveryRefused } from '../api/errors';

function sqliteDb(): OutboxDb & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  return {
    raw,
    execAsync: async (sql) => {
      raw.exec(sql);
    },
    runAsync: async (sql, params) => ({ changes: Number(raw.prepare(sql).run(...params).changes) }),
    getAllAsync: async <T,>(sql: string, params: (string | number | null)[]) =>
      raw.prepare(sql).all(...params) as T[],
    getFirstAsync: async <T,>(sql: string, params: (string | number | null)[]) =>
      (raw.prepare(sql).get(...params) ?? null) as T | null,
  };
}

function envelope(commandId: string, text = 'texto da redação'): CommandEnvelope<{ text: string }> {
  return { commandId, issuedAt: '2026-10-31T12:00:00.000Z', payload: { text } };
}

function accepted(commandId: string): CommandAccepted {
  return { commandId, status: 'accepted', receivedAt: '2026-10-31T12:00:01.000Z' };
}

function setup(sendImpl?: (route: string, command: CommandEnvelope<unknown>) => Promise<CommandAccepted>) {
  const db = sqliteDb();
  let clock = 1_000_000;
  const send = jest.fn(sendImpl ?? (async (_route: string, command: CommandEnvelope<unknown>) => accepted(command.commandId)));
  const setTimer = jest.fn(() => 'handle');
  const onRelease = jest.fn((_route: string, _body: string) => undefined);
  const outbox = createOutbox({
    db,
    send,
    now: () => clock,
    random: () => 0,
    setTimer,
    clearTimer: jest.fn(),
    onRelease,
  });
  return {
    onRelease,
    db,
    send,
    setTimer,
    outbox,
    advance: (ms: number) => {
      clock += ms;
    },
    now: () => clock,
  };
}

function stateOf(db: OutboxDb & { raw: DatabaseSync }, commandId: string) {
  return db.raw.prepare('SELECT * FROM outbox WHERE command_id = ?').get(commandId) as
    | { state: OutboxState; body: string | null; attempts: number; next_attempt_at: number; last_error_code: string | null }
    | undefined;
}

describe('backoffDelayMs', () => {
  it('cresce exponencialmente a partir de 2 s e para em 5 min', () => {
    expect([0, 1, 2, 3].map((attempts) => backoffDelayMs(attempts, () => 0))).toEqual([2000, 4000, 8000, 16000]);
    expect(backoffDelayMs(20, () => 0)).toBe(300_000);
  });

  it('soma até 20% de sorteio', () => {
    expect(backoffDelayMs(0, () => 1)).toBe(2400);
    expect(backoffDelayMs(20, () => 1)).toBe(360_000);
  });
});

describe('createOutbox', () => {
  it('grava antes de enviar e mantém o corpo enquanto o envio está em andamento', async () => {
    let release: (value: CommandAccepted) => void = () => undefined;
    const { outbox, db, send } = setup(() => new Promise<CommandAccepted>((resolve) => (release = resolve)));

    await outbox.enqueue({ userId: 'u1', route: 'submit-essay', command: envelope('c1') });
    await new Promise((resolve) => setImmediate(resolve));

    expect(send).toHaveBeenCalledTimes(1);
    expect(stateOf(db, 'c1')).toMatchObject({ state: 'sending' });
    expect(JSON.parse(stateOf(db, 'c1')?.body ?? '{}').payload.text).toBe('texto da redação');

    release(accepted('c1'));
    await outbox.flush('u1');
    expect(stateOf(db, 'c1')).toMatchObject({ state: 'received', body: null });
  });

  it('apaga o corpo depois do 202 e envia o envelope original', async () => {
    const { outbox, db, send } = setup();
    await outbox.enqueue({ userId: 'u1', route: 'submit-essay', command: envelope('c1') });
    await outbox.flush('u1');

    expect(send).toHaveBeenCalledWith('submit-essay', envelope('c1'));
    expect(stateOf(db, 'c1')).toMatchObject({ state: 'received', body: null });
  });

  it('recupera linhas em sending após uma queda e reenvia com o mesmo commandId', async () => {
    const db = sqliteDb();
    db.raw.exec(OUTBOX_SCHEMA);
    db.raw
      .prepare(
        "INSERT INTO outbox VALUES ('c1', 'u1', 'submit-essay', NULL, ?, 'sending', 0, 0, NULL, 1, 1)",
      )
      .run(JSON.stringify(envelope('c1')));
    const send = jest.fn(async (_route: string, command: CommandEnvelope<unknown>) => accepted(command.commandId));
    const outbox = createOutbox({ db, send, now: () => 5_000, setTimer: jest.fn(), clearTimer: jest.fn() });

    await outbox.flush('u1');

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1].commandId).toBe('c1');
    expect(stateOf(db, 'c1')?.state).toBe('received');
  });

  it('envia em ordem e interrompe a rodada em erro de rede, com atraso crescente', async () => {
    const calls: string[] = [];
    const { outbox, db, advance, now, setTimer } = setup(async (_route, command) => {
      calls.push(command.commandId);
      throw new ApiRequestError({ kind: 'network' });
    });
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c1') });
    advance(1);
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c2') });
    await outbox.flush('u1');

    expect(calls).toEqual(['c1']);
    expect(stateOf(db, 'c1')).toMatchObject({ state: 'queued-locally', attempts: 1, last_error_code: 'NETWORK' });
    expect(stateOf(db, 'c1')?.next_attempt_at).toBe(now() + 2000);
    expect(stateOf(db, 'c2')).toMatchObject({ state: 'queued-locally', attempts: 0 });
    expect(setTimer).toHaveBeenLastCalledWith(expect.any(Function), expect.any(Number));
  });

  it('um envio de redação parado não segura os comandos da outra fila', async () => {
    const calls: string[] = [];
    const { outbox, db, advance } = setup(async (route, command) => {
      calls.push(command.commandId);
      if (route === 'submit-essay') throw new ApiRequestError({ kind: 'http', status: 503 });
      return accepted(command.commandId);
    });
    await outbox.enqueue({ userId: 'u1', route: 'submit-essay', command: envelope('e1') });
    await outbox.flush('u1');
    advance(1);
    await outbox.enqueue({ userId: 'u1', route: 'record-focus-session', command: envelope('f1') });
    await outbox.enqueue({ userId: 'u1', route: 'record-consent', command: envelope('a1') });
    await outbox.flush('u1');

    expect(calls).toEqual(['e1', 'f1']);
    expect(stateOf(db, 'f1')).toMatchObject({ state: 'received' });
    // O aceite anda na fila da redação: sai na ordem dela.
    expect(stateOf(db, 'a1')).toMatchObject({ state: 'queued-locally', attempts: 0 });
  });

  it('o pedido de leitura da assinatura parado pelo limite não segura as respostas, nem conta como pendência', async () => {
    const { outbox, db, advance } = setup(async (route, command) => {
      if (route === 'refresh-entitlements') throw new ApiRequestError({ kind: 'http', status: 429 });
      return accepted(command.commandId);
    });
    await outbox.enqueue({ userId: 'u1', route: 'refresh-entitlements', command: envelope('s1') });
    await outbox.flush('u1');
    advance(1);
    await outbox.enqueue({ userId: 'u1', route: 'answer-question', command: envelope('q1') });
    await outbox.flush('u1');

    expect(stateOf(db, 'q1')).toMatchObject({ state: 'received' });
    expect(stateOf(db, 's1')).toMatchObject({ state: 'queued-locally' });
    expect(await outbox.countPending('u1')).toBe(0);
  });

  it('um relato parado pelo limite diário não segura as respostas do aluno', async () => {
    const calls: string[] = [];
    const { outbox, db, advance } = setup(async (route, command) => {
      calls.push(command.commandId);
      if (route === 'submit-feedback') throw new ApiRequestError({ kind: 'http', status: 429 });
      return accepted(command.commandId);
    });
    await outbox.enqueue({ userId: 'u1', route: 'submit-feedback', command: envelope('r1') });
    await outbox.flush('u1');
    advance(1);
    await outbox.enqueue({ userId: 'u1', route: 'answer-question', command: envelope('q1') });
    await outbox.flush('u1');

    expect(calls).toEqual(['r1', 'q1']);
    expect(stateOf(db, 'q1')).toMatchObject({ state: 'received' });
    expect(stateOf(db, 'r1')).toMatchObject({ state: 'queued-locally' });
  });

  it('agenda o próximo envio pelo primeiro de cada fila, sem repetir em seguida', async () => {
    const { outbox, advance, setTimer } = setup(async () => {
      throw new ApiRequestError({ kind: 'network' });
    });
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c1') });
    await outbox.flush('u1');
    advance(1);
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c2') });
    await outbox.flush('u1');

    expect(setTimer).toHaveBeenLastCalledWith(expect.any(Function), 1999);
  });

  it('marca como failed, sem repetir, o envio que o app desistiu de fazer', async () => {
    const { outbox, db } = setup(async () => {
      throw new DeliveryRefused('PHOTO_MISSING');
    });
    await outbox.enqueue({ userId: 'u1', route: 'submit-essay', command: envelope('c1') });
    await outbox.flush('u1');

    expect(stateOf(db, 'c1')).toMatchObject({ state: 'failed', last_error_code: 'PHOTO_MISSING' });
    expect(stateOf(db, 'c1')?.body).not.toBeNull();
  });

  it('respeita a ordem de criação e só envia o que já venceu', async () => {
    const calls: string[] = [];
    const { outbox, advance } = setup(async (_route, command) => {
      calls.push(command.commandId);
      return accepted(command.commandId);
    });
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c1') });
    advance(10);
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c2') });
    await outbox.flush('u1');
    expect(calls).toEqual(['c1', 'c2']);
  });

  it('marca só o comando rejeitado como failed, mantém o corpo e segue para o próximo', async () => {
    const { outbox, db, send } = setup(async (_route, command) => {
      if (command.commandId === 'c1') {
        throw new ApiRequestError({
          kind: 'http',
          status: 403,
          apiError: { code: 'PREMIUM_REQUIRED', message: 'Premium', correlationId: 'c1' },
        });
      }
      return accepted(command.commandId);
    });
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c1') });
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c2') });
    await outbox.flush('u1');

    expect(send).toHaveBeenCalledTimes(2);
    expect(stateOf(db, 'c1')).toMatchObject({ state: 'failed', last_error_code: 'PREMIUM_REQUIRED' });
    expect(stateOf(db, 'c1')?.body).not.toBeNull();
    expect(stateOf(db, 'c2')?.state).toBe('received');
  });

  it('usa o maior entre o atraso crescente e o Retry-After do 429', async () => {
    const { outbox, db, now } = setup(async () => {
      throw new ApiRequestError({ kind: 'http', status: 429, retryAfterMs: 30_000 });
    });
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c1') });
    await outbox.flush('u1');
    expect(stateOf(db, 'c1')?.next_attempt_at).toBe(now() + 30_000);
    expect(stateOf(db, 'c1')?.last_error_code).toBe('HTTP_429');
  });

  it('não reenvia antes do horário e reenvia quando ele chega', async () => {
    let fail = true;
    const { outbox, db, send, advance } = setup(async (_route, command) => {
      if (fail) throw new ApiRequestError({ kind: 'http', status: 503 });
      return accepted(command.commandId);
    });
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c1') });
    await outbox.flush('u1');
    expect(send).toHaveBeenCalledTimes(1);

    fail = false;
    await outbox.flush('u1');
    expect(send).toHaveBeenCalledTimes(1);

    advance(2000);
    await outbox.flush('u1');
    expect(send).toHaveBeenCalledTimes(2);
    expect(stateOf(db, 'c1')?.state).toBe('received');
  });

  it('só envia comandos do usuário atual', async () => {
    const { outbox, db, send } = setup();
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c1') });
    await outbox.flush('u1');
    send.mockClear();
    db.raw
      .prepare("INSERT INTO outbox VALUES ('c2', 'u2', 'r', NULL, ?, 'queued-locally', 0, 0, NULL, 1, 1)")
      .run(JSON.stringify(envelope('c2')));

    await outbox.flush('u1');
    expect(send).not.toHaveBeenCalled();
    expect(stateOf(db, 'c2')?.state).toBe('queued-locally');
  });

  it('guarda o identificador do recurso e o mantém depois que o corpo é apagado', async () => {
    const { outbox } = setup();
    await outbox.enqueue({ userId: 'u1', route: 'submit-essay', resourceId: 'essay-1', command: envelope('c1') });
    await outbox.flush('u1');

    const row = await outbox.getByResourceId('u1', 'essay-1');
    expect(row).toMatchObject({ commandId: 'c1', resourceId: 'essay-1', state: 'received', body: null });
    expect(await outbox.getByResourceId('u2', 'essay-1')).toBeNull();
  });

  it('executa uma rodada por vez', async () => {
    let release: (value: CommandAccepted) => void = () => undefined;
    const { outbox, send } = setup(() => new Promise<CommandAccepted>((resolve) => (release = resolve)));
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c1') });
    await new Promise((resolve) => setImmediate(resolve));

    const second = outbox.flush('u1');
    release(accepted('c1'));
    await second;
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('notifica observadores a cada mudança de estado', async () => {
    const { outbox } = setup();
    const seen: OutboxState[] = [];
    outbox.observe('c1', (state) => seen.push(state));
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c1') });
    await outbox.flush('u1');
    expect(seen).toEqual(['queued-locally', 'sending', 'received']);
  });

  it('descarta, conta pendências e limpa linhas received antigas', async () => {
    const { outbox, db, advance } = setup(async () => {
      throw new ApiRequestError({ kind: 'http', status: 400 });
    });
    await outbox.enqueue({ userId: 'u1', route: 'submit-essay', command: envelope('c1') });
    await outbox.flush('u1');
    expect(await outbox.countPending('u1')).toBe(1);

    await outbox.discard('c1');
    expect(stateOf(db, 'c1')).toBeUndefined();
    expect(await outbox.countPending('u1')).toBe(0);

    db.raw.prepare("INSERT INTO outbox VALUES ('c9', 'u1', 'r', NULL, NULL, 'received', 0, 0, NULL, 1, ?)").run(1_000_000);
    advance(8 * 24 * 60 * 60_000);
    await outbox.purgeReceived();
    expect(stateOf(db, 'c9')).toBeUndefined();
  });

  it('não conta como pendência o registro do aparelho nem recusas que o aluno não resolve, e as limpa', async () => {
    const { outbox, db, advance } = setup(async (route) => {
      throw new ApiRequestError(route === 'register-push-token' ? { kind: 'network' } : { kind: 'http', status: 400 });
    });
    await outbox.enqueue({ userId: 'u1', route: 'record-routine-progress', command: envelope('c1') });
    await outbox.flush('u1');
    await outbox.enqueue({ userId: 'u1', route: 'register-push-token', command: envelope('c2') });
    await outbox.flush('u1');

    expect(stateOf(db, 'c1')?.state).toBe('failed');
    expect(stateOf(db, 'c2')?.state).toBe('queued-locally');
    expect(await outbox.countPending('u1')).toBe(0);

    advance(8 * 24 * 60 * 60_000);
    await outbox.purgeReceived();
    expect(stateOf(db, 'c1')).toBeUndefined();
    expect(stateOf(db, 'c2')).toBeDefined();
  });

  it('descarta todos os pendentes do usuário no logout confirmado', async () => {
    const { outbox, db } = setup(async () => {
      throw new ApiRequestError({ kind: 'network' });
    });
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c1') });
    await outbox.enqueue({ userId: 'u2', route: 'r', command: envelope('c2') });
    await outbox.discardAll('u1');
    expect(stateOf(db, 'c1')).toBeUndefined();
    expect(stateOf(db, 'c2')).toBeDefined();
  });

  it('mantém o comando na fila quando a renovação do token falha (401), sem marcá-lo como failed', async () => {
    const { outbox, db, now } = setup(async () => {
      throw new ApiRequestError({ kind: 'http', status: 401 });
    });
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c1') });
    await outbox.flush('u1');

    expect(stateOf(db, 'c1')).toMatchObject({ state: 'queued-locally', attempts: 1, last_error_code: 'HTTP_401' });
    expect(stateOf(db, 'c1')?.body).not.toBeNull();
    expect(stateOf(db, 'c1')?.next_attempt_at).toBe(now() + 2000);
  });

  it('segura o que a rota ainda não enviou, sem apagar o conteúdo, e libera a fila', async () => {
    const calls: string[] = [];
    const { outbox, db, advance } = setup(async (route, command) => {
      calls.push(command.commandId);
      if (route === 'submit-essay') throw new ApiRequestError({ kind: 'http', status: 503 });
      return accepted(command.commandId);
    });
    await outbox.enqueue({ userId: 'u1', route: 'submit-essay', command: envelope('e1') });
    await outbox.flush('u1');

    await outbox.hold('u1', 'submit-essay', 'CONSENT_REQUIRED');
    advance(1);
    await outbox.enqueue({ userId: 'u1', route: 'record-consent', command: envelope('a1') });
    await outbox.flush('u1');

    expect(calls).toEqual(['e1', 'a1']);
    expect(stateOf(db, 'e1')).toMatchObject({ state: 'failed', last_error_code: 'CONSENT_REQUIRED' });
    expect(stateOf(db, 'e1')?.body).not.toBeNull();
    expect(stateOf(db, 'a1')).toMatchObject({ state: 'received' });
  });

  it('não envia um comando descartado depois de a rodada tê-lo selecionado', async () => {
    let releaseFirst: (value: CommandAccepted) => void = () => undefined;
    const sent: string[] = [];
    const { outbox } = setup((_route, command) => {
      sent.push(command.commandId);
      return new Promise<CommandAccepted>((resolve) => (releaseFirst = resolve));
    });
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c1') });
    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c2') });
    await new Promise((resolve) => setImmediate(resolve));

    expect(sent).toEqual(['c1']);
    await outbox.discard('c2');
    releaseFirst(accepted('c1'));
    await outbox.flush('u1');

    expect(sent).toEqual(['c1']);
  });

  it('atende um comando gravado enquanto o próximo envio está sendo agendado', async () => {
    const db = sqliteDb();
    let gate: (() => void) | null = null;
    const slowDb: OutboxDb = {
      ...db,
      getAllAsync: async <T,>(sql: string, params: (string | number | null)[]) => {
        const result = await db.getAllAsync<T>(sql, params);
        if (sql.startsWith('SELECT route, next_attempt_at') && gate === null) {
          // Segura a primeira consulta de agendamento até um novo comando ser gravado.
          await new Promise<void>((resolve) => (gate = resolve));
        }
        return result;
      },
    };
    const send = jest.fn(async (_route: string, command: CommandEnvelope<unknown>) => accepted(command.commandId));
    const outbox = createOutbox({ db: slowDb, send, now: () => 1_000_000, setTimer: jest.fn(), clearTimer: jest.fn() });

    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c1') });
    await new Promise((resolve) => setImmediate(resolve));
    expect(gate).not.toBeNull();

    await outbox.enqueue({ userId: 'u1', route: 'r', command: envelope('c2') });
    (gate as (() => void) | null)?.();
    await outbox.flush('u1');

    expect(send.mock.calls.map((call) => call[1].commandId)).toEqual(['c1', 'c2']);
  });
});

describe('conteúdo que deixa de ser preciso', () => {
  const textOf = (body: string) => (JSON.parse(body) as CommandEnvelope<{ text: string }>).payload.text;
  const released = (onRelease: jest.Mock) => onRelease.mock.calls.map(([route, body]) => [route, textOf(body as string)]);

  it('só é liberado depois de o servidor confirmar', async () => {
    let fail = true;
    const { outbox, onRelease, advance } = setup(async (_route, command) => {
      if (fail) throw new ApiRequestError({ kind: 'network' });
      return accepted(command.commandId);
    });
    await outbox.enqueue({ userId: 'u1', route: 'submit-essay', command: envelope('c1', 'um') });
    await outbox.flush('u1');
    expect(onRelease).not.toHaveBeenCalled();

    fail = false;
    advance(60_000);
    await outbox.flush('u1');

    expect(released(onRelease)).toEqual([['submit-essay', 'um']]);
  });

  it('fica guardado quando o envio é recusado, e sai quando o aluno descarta', async () => {
    const { outbox, onRelease } = setup(async () => {
      throw new DeliveryRefused('ESSAY_DAILY_LIMIT');
    });
    await outbox.enqueue({ userId: 'u1', route: 'submit-essay', command: envelope('c1', 'um') });
    await outbox.flush('u1');
    expect(onRelease).not.toHaveBeenCalled();

    await outbox.discard('c1');

    expect(released(onRelease)).toEqual([['submit-essay', 'um']]);
  });

  it('sai com o descarte de tudo o que é do aluno, e uma falha na limpeza não interrompe', async () => {
    const { outbox, onRelease, db } = setup(async () => {
      throw new ApiRequestError({ kind: 'network' });
    });
    await outbox.enqueue({ userId: 'u1', route: 'submit-essay', command: envelope('c1', 'um') });
    await outbox.enqueue({ userId: 'u1', route: 'submit-essay', command: envelope('c2', 'dois') });
    await outbox.flush('u1');
    onRelease.mockImplementationOnce(() => {
      throw new Error('arquivo');
    });

    await outbox.discardAll('u1');

    expect(onRelease).toHaveBeenCalledTimes(2);
    expect(stateOf(db, 'c2')).toBeUndefined();
  });
});
