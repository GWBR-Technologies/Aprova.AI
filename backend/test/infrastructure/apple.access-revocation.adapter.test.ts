import { randomUUID } from 'node:crypto';

import pino from 'pino';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { makeRequestAccountDeletionHandler } from '../../src/application/commands/request-account-deletion.handler.ts';
import { AccessRevocationRejected } from '../../src/application/ports/access-revocation.port.ts';
import { unconfiguredSubscriberRemoval } from '../../src/infrastructure/billing/unconfigured.subscription-provider.adapter.ts';
import { makeAccountDeletionProcessor } from '../../src/workers/account-deletion/account-deletion.worker.ts';
import { deletionCommand, deliveryOf } from '../support/account-deletion.ts';
import { startApple } from '../support/apple-server.ts';
import { memoryEssayImages } from '../support/essay-images.ts';
import { memoryStore } from '../support/memory-store.ts';

describe('revogação do acesso na Apple', () => {
  let apple: Awaited<ReturnType<typeof startApple>>;
  beforeEach(async () => {
    apple = await startApple();
  });
  afterEach(() => apple.close());

  it('do pedido de exclusão ao apagamento, o acesso é revogado', async () => {
    const store = memoryStore();
    const revocation = apple.provider();
    const deps = { uow: store.uow, now: () => new Date(), newId: randomUUID, logger: pino({ level: 'silent' }), revocation };
    const userId = await store.uow.run((tx) => tx.users.findOrCreate('apple', 'aluno'));
    await makeRequestAccountDeletionHandler(deps)(userId, deletionCommand(randomUUID(), { appleAuthorizationCode: 'codigo' }));
    const requested = store.state.outbox.at(-1)!.message;
    await makeAccountDeletionProcessor({ ...deps, images: memoryEssayImages().images, subscriptions: unconfiguredSubscriberRemoval })(deliveryOf(requested));

    expect(apple.revoked).toEqual(['token-de-codigo']);
    expect(store.state.users.size).toBe(0);
    expect(store.state.deletions.get(userId)?.revocation).toBeNull();
  });

  it('um código já usado é recusa definitiva', async () => {
    const provider = apple.provider();
    await provider.exchange('codigo');
    await expect(provider.exchange('codigo')).rejects.toThrow(new AccessRevocationRejected('Apple: status 400, invalid_grant'));
  });

  it('chave errada, resposta estranha, erro da Apple e demora são falhas a repetir, sem mostrar a resposta', async () => {
    const failure = async (work: Promise<unknown>) => {
      const err: unknown = await work.then(() => null, (e: unknown) => e);
      expect(err).toBeInstanceOf(Error);
      expect(err).not.toBeInstanceOf(AccessRevocationRejected);
      return (err as Error).message;
    };
    expect(await failure(apple.provider({ keyId: 'OUTRA' }).exchange('codigo'))).toBe('Apple: status 400, invalid_client');
    apple.setReply({ status: 200, body: '{"access_token":"segredo"}' });
    expect(await failure(apple.provider().exchange('codigo'))).toBe('Apple: resposta fora do formato esperado');
    apple.setReply({ status: 503, body: '<html>segredo</html>' });
    expect(await failure(apple.provider().revoke('token'))).toBe('Apple: status 503');
    apple.setReply('hang');
    expect(await failure(apple.provider({ timeoutMs: 50 }).revoke('token'))).toBe('Apple: tempo limite ou falha de conexão');
  });
});
