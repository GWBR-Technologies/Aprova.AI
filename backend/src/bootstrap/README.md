# backend/src/bootstrap

Composition roots (`api.ts`, `worker.ts`, `relay.ts` e `migrate.ts`): ligam portas a adaptadores e iniciam cada processo.

- Pode importar: todas as camadas.
- Não pode importar: —

Hoje: os processos `api.ts`, `worker.ts`, `relay.ts` e `migrate.ts`; o `env.ts`, que lê as variáveis (§18 do guia de back-end); o `shutdown.ts`; os módulos de apoio `ai.ts`, `local-only.ts`, `operator-database.ts` e `storage.ts`; e os scripts de `npm run` `account-deletions.ts`, `compare-essays.ts`, `content.ts`, `question-progress.ts` e `test-premium.ts`.

Regras completas em `docs/ARQUITETURA.md` (§10).
