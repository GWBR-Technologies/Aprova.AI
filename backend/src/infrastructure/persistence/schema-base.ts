import { sql } from 'drizzle-orm';
import { check, pgSchema, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

import type { AccountStatus } from '../../application/ports/account.port.ts';

import type { IdentityProvider } from '@contracts/auth/auth.ts';

// O que os outros arquivos de esquema usam, à parte para que eles possam referenciar uns aos outros sem ciclo.

export const write = pgSchema('write');
export const read = pgSchema('read');

// E-mail e nome não são guardados: minimização de dados até haver necessidade (LGPD).
export const users = write.table(
  'users',
  {
    id: uuid('id').primaryKey(),
    provider: text('provider').$type<IdentityProvider>().notNull(),
    providerSub: text('provider_sub').notNull(),
    status: text('status').$type<AccountStatus>().notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [
    unique().on(t.provider, t.providerSub),
    check('users_provider_check', sql`${t.provider} IN ('google', 'apple')`),
    check('users_status_check', sql`${t.status} IN ('active', 'deleting')`),
  ],
);
