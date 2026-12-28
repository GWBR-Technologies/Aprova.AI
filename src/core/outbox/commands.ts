import * as Crypto from 'expo-crypto';

import type { CommandEnvelope } from '@contracts/commands/command-envelope';

import { discardCommand, enqueueCommand, listOutbox, observeOutbox } from './instance';
import type { OutboxState } from './outbox';

export function newCommand<T>(payload: T): CommandEnvelope<T> {
  return { commandId: Crypto.randomUUID(), issuedAt: new Date().toISOString(), payload };
}

/** `queued` é o comando guardado no aparelho, que o outbox envia quando conseguir. */
export type Delivery = 'received' | 'queued' | 'failed';

/**
 * Grava o comando no outbox e espera um pouco pela resposta, para a tela dizer o que aconteceu. A
 * recusa definitiva tira o comando da fila: quem chamou mostra o erro e o aluno decide refazer.
 */
export async function deliverCommand<T>(userId: string, route: string, payload: T, waitMs = 4_000): Promise<Delivery> {
  const command = newCommand(payload);
  let settle: (delivery: Delivery) => void = () => undefined;
  const outcome = new Promise<Delivery>((resolve) => {
    settle = resolve;
  });
  let sent = false;
  const stop = observeOutbox(command.commandId, (state) => {
    if (state === 'sending') sent = true;
    else if (state === 'received' || state === 'failed') settle(state);
    else if (sent) settle('queued');
  });
  const timer = setTimeout(() => settle('queued'), waitMs);

  try {
    await enqueueCommand({ userId, route, command });
    const delivery = await outcome;
    if (delivery === 'failed') await discardCommand(command.commandId);
    return delivery;
  } finally {
    clearTimeout(timer);
    stop();
  }
}

/**
 * Comandos da rota que o servidor ainda não confirmou, do mais antigo ao mais novo, para a consulta
 * mostrar o que o aluno já salvou neste aparelho.
 */
export async function pendingCommands<T>(
  userId: string,
  route: string,
  states: readonly OutboxState[] = ['queued-locally', 'sending'],
): Promise<CommandEnvelope<T>[]> {
  const rows = await listOutbox(userId);
  return rows
    .filter((row) => row.route === route && row.body !== null && states.includes(row.state))
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((row) => JSON.parse(row.body as string) as CommandEnvelope<T>);
}

/** Só o conteúdo de `pendingCommands`. */
export async function pendingPayloads<T>(userId: string, route: string, states?: readonly OutboxState[]): Promise<T[]> {
  return (await pendingCommands<T>(userId, route, states)).map((command) => command.payload);
}
