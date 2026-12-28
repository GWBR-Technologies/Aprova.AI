import { and, count, eq, gte, lt, sql } from 'drizzle-orm';

import { CommandIdConflict } from '../../application/errors.ts';
import type { CommandLogRepository } from '../../application/ports/command-log.port.ts';
import { canonicalJson, sha256 } from './canonical-json.ts';
import type { Executor } from './database.ts';
import { commandLog } from './schema.ts';

export function commandLogRepository(db: Executor): CommandLogRepository {
  const stored = async (userId: string, commandId: string) => {
    const [row] = await db
      .select({ commandType: commandLog.commandType, payloadHash: commandLog.payloadHash, response: commandLog.response })
      .from(commandLog)
      .where(and(eq(commandLog.userId, userId), eq(commandLog.commandId, commandId)));
    return row;
  };

  return {
    async claim(userId, cmd, type) {
      const payloadHash = sha256(canonicalJson(cmd.payload));
      // Se outra transação reivindicou o mesmo commandId e ainda não terminou, o INSERT espera por
      // ela no índice único; só então devolve "nada inserido" (§6 do guia).
      const inserted = await db
        .insert(commandLog)
        .values({ userId, commandId: cmd.commandId, commandType: type, payloadHash, response: sql`'{}'::jsonb` })
        .onConflictDoNothing()
        .returning({ commandId: commandLog.commandId });
      if (inserted.length > 0) return { replayed: false };

      const existing = await stored(userId, cmd.commandId);
      if (!existing || existing.commandType !== type || !existing.payloadHash.equals(payloadHash)) {
        throw new CommandIdConflict();
      }
      return { replayed: true, response: existing.response };
    },

    async find(userId, cmd, type) {
      const existing = await stored(userId, cmd.commandId);
      if (!existing) return null;
      if (existing.commandType !== type || !existing.payloadHash.equals(sha256(canonicalJson(cmd.payload)))) throw new CommandIdConflict();
      return existing.response;
    },

    async complete(userId, commandId, response) {
      await db
        .update(commandLog)
        .set({ response })
        .where(and(eq(commandLog.userId, userId), eq(commandLog.commandId, commandId)));
    },

    async countSince(userId, type, since) {
      const [row] = await db
        .select({ total: count() })
        .from(commandLog)
        .where(and(eq(commandLog.userId, userId), eq(commandLog.commandType, type), gte(commandLog.receivedAt, since)));
      return row?.total ?? 0;
    },

    async deleteReceivedBefore(before) {
      const { rowCount } = await db.delete(commandLog).where(lt(commandLog.receivedAt, before));
      return rowCount ?? 0;
    },
  };
}
