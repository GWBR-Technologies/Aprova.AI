# backend/src/infrastructure

Adaptadores das portas: fila BullMQ e alternativas (`queue/`), write store, read store e outbox (`persistence/`), e a IA GPT 6.1 - Terra com prompts versionados (`ai/`).

- Pode importar: `application/ports`, `domain` e `contracts`.
- Não pode importar: `api` e `workers`.

Hoje: `persistence/` (esquema Drizzle, repositórios e unidade de trabalho), `queue/` (BullMQ), `ai/` (OpenAI e registro de prompts), `auth/` (OIDC Google e Apple, JWT), `observability/` (pino e prom-client), `push/` (envio de push pela Expo), `content/`, `storage/` e `essay-sample/`.

Regras completas em `docs/ARQUITETURA.md` (§10).
