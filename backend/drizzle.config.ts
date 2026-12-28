import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: ['./src/infrastructure/persistence/schema.ts', './src/infrastructure/persistence/schema-study.ts', './src/infrastructure/persistence/schema-content.ts'],
  out: './migrations',
  schemaFilter: ['write', 'read'],
});
