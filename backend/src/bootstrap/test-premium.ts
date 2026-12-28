import { eq } from 'drizzle-orm';
import { z } from 'zod';

import { createDatabase } from '../infrastructure/persistence/database.ts';
import { entitlements, users } from '../infrastructure/persistence/schema.ts';
import { requireEnv } from './env.ts';
import { isDevelopmentOrTest, isLocalDatabase } from './local-only.ts';

// Libera ou remove o Premium de um usuário em desenvolvimento e teste. Não é a fonte do Premium, que
// é a assinatura na loja (§14 do guia): nenhuma rota usa este comando.
//   npm run premium:test -- grant <userId> <validade em ISO 8601>
//   npm run premium:test -- revoke <userId>
const USAGE = 'Uso: test-premium.ts grant <userId> <validade ISO 8601> | revoke <userId>';

const argsSchema = z.union([
  z.tuple([z.literal('grant'), z.uuid(), z.iso.datetime({ offset: true })]),
  z.tuple([z.literal('revoke'), z.uuid()]),
]);

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

if (!isDevelopmentOrTest()) stop('Recusado: o comando só roda com NODE_ENV=development ou NODE_ENV=test.');

const parsed = argsSchema.safeParse(process.argv.slice(2));
if (!parsed.success) stop(USAGE);
const [action, userId, until] = parsed.data;
const validUntil = until === undefined ? null : new Date(until);
if (validUntil && validUntil <= new Date()) stop('Recusado: a validade precisa estar no futuro.');

const databaseUrl = requireEnv('DATABASE_URL');
if (!isLocalDatabase(databaseUrl)) {
  stop('Recusado: o comando só roda contra um banco local (localhost, 127.0.0.1 ou ::1).');
}

const db = createDatabase(databaseUrl, 1);
try {
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId));
  if (!user) {
    console.error('Usuário não encontrado: ele precisa ter entrado no app pelo menos uma vez.');
    process.exitCode = 1;
  } else {
    const row = { plan: action === 'grant' ? ('PREMIUM' as const) : ('FREE' as const), validUntil, updatedAt: new Date() };
    await db.insert(entitlements).values({ userId, ...row }).onConflictDoUpdate({ target: entitlements.userId, set: row });
    console.log(validUntil ? `Premium de teste liberado até ${validUntil.toISOString()}` : 'Premium de teste removido');
  }
} finally {
  await db.$client.end();
}
