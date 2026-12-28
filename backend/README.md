# backend

API de comandos e consultas, relay do outbox e Workers do Aprova.AI, no estilo EDA + CQRS: comandos respondem `202 Accepted` e os Workers processam em segundo plano com BullMQ. A arquitetura completa está em [`docs/ARQUITETURA.md`](../docs/ARQUITETURA.md) (§4 a §7 e §10).

Stack declarada em `package.json` e `Dockerfile`: Node.js 24, Fastify 5, Drizzle ORM, PostgreSQL 18, BullMQ e Redis 8.2.

## Pré-requisitos

- Node.js 24 ou superior (`engines` em `package.json` exige `>=24`).
- Docker, para subir PostgreSQL e Redis de desenvolvimento com `infra/compose.dev.yml`.

## Instalação e dependências

Este pacote tem `package.json` e `package-lock.json` próprios. Instale a partir de `backend/`:

```bash
cd backend
npm ci
```

Não há etapa de build: os arquivos `.ts` são executados diretamente pelo Node, e os imports usam a extensão `.ts`.

## Scripts

Todos os scripts estão em `backend/package.json`.

| Script | Comando executado | Uso |
| --- | --- | --- |
| `npm run dev:api` | `node --watch src/bootstrap/api.ts` | API com recarga automática |
| `npm run start:api` | `node src/bootstrap/api.ts` | API sem recarga (é o `CMD` da imagem) |
| `npm run start:worker` | `node src/bootstrap/worker.ts` | Workers das filas |
| `npm run start:relay` | `node src/bootstrap/relay.ts` | Relay do outbox, reconciliação e limpeza |
| `npm run typecheck` | `tsc --noEmit` | Verificação de tipos |
| `npm run lint` | `eslint .` | ESLint com `eslint.config.js` |
| `npm test` | `vitest run` | Testes com `vitest.config.ts` |
| `npm run db:generate` | `drizzle-kit generate` | Gera SQL em `migrations/` a partir do esquema |
| `npm run db:migrate` | `node src/bootstrap/migrate.ts` | Aplica as migrações pendentes (usa `DATABASE_URL`) |
| `npm run content:check`, `content:import`, `content:review`, `content:publish`, `content:topics`, `content:pack` e `content:withdraw` | `node src/bootstrap/content.ts <comando>` | Operação do acervo de questões: conferir, importar, revisar, publicar, listar temas, empacotar e retirar |
| `npm run accounts:export-deletions` e `accounts:reapply-deletions` | `node src/bootstrap/account-deletions.ts export` e `reapply` | Exportar e reaplicar pedidos de exclusão de conta |
| `npm run progress:rebuild` | `node src/bootstrap/question-progress.ts` | Reconstrói a projeção de progresso das questões |
| `npm run premium:test` | `node src/bootstrap/test-premium.ts` | Ferramenta de teste do plano Premium (ver o cabeçalho do arquivo) |
| `npm run essays:compare` | `node src/bootstrap/compare-essays.ts` | Compara a correção de redações entre versões de prompt, com amostra fora do repositório |
| `npm run ai:fake` | `node test/fake-ai/run.ts` | Roda o fluxo com a IA imitada |

## Variáveis de ambiente

Os nomes, os valores padrão e a origem de cada variável estão em [`docs/VARIAVEIS-DE-AMBIENTE.md`](../docs/VARIAVEIS-DE-AMBIENTE.md). Os processos leem as variáveis em `src/bootstrap/`. Uma variável obrigatória ausente faz o processo parar na partida, citando só o nome.

Obrigatórias para cada processo:

- **API** (`src/bootstrap/api.ts`): `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`, `GOOGLE_CLIENT_IDS`, `APPLE_CLIENT_ID`.
- **Worker** (`src/bootstrap/worker.ts`): `DATABASE_URL` e `REDIS_URL` sempre. Só quando `AI_PROMPT_VERSION` está registrada, também `OPENAI_API_KEY`, `AI_MODEL`, `AI_TIMEOUT_MS` e as três `AI_PRICE_*`.
- **Relay** (`src/bootstrap/relay.ts`): `DATABASE_URL` e `REDIS_URL`.
- **Migrate** (`src/bootstrap/migrate.ts`): `DATABASE_URL`, que precisa ser do papel dono dos esquemas.

Nunca coloque valores reais em arquivos versionados. Em produção, os valores ficam em `/opt/aprova/secrets/` (ver `infra/env/*.example`).

## Rodar localmente

1. Suba PostgreSQL e Redis, na raiz do repositório:

   ```bash
   docker compose -f infra/compose.dev.yml up -d
   ```

   O Compose publica as portas só em `127.0.0.1` (5432 e 6379). As credenciais de desenvolvimento estão no próprio `infra/compose.dev.yml`.

2. Defina as variáveis no shell, conforme a lista acima. Use valores fictícios de desenvolvimento e não os grave em arquivo versionado.

3. Aplique as migrações com o papel dono dos esquemas:

   ```bash
   cd backend
   npm run db:migrate
   ```

4. Rode a API, o relay e o Worker, cada um em um terminal:

   ```bash
   npm run dev:api
   npm run start:relay
   npm run start:worker
   ```

A API escuta em `0.0.0.0` na porta `PORT` (padrão `3000`). Ela expõe:

- `GET /healthz`: responde `{ "status": "ok" }`, sem consultar dependências.
- `GET /readyz`: verifica PostgreSQL (`select 1`) e Redis (`PING`). Responde `200` com `{ "status": "ready", "version": ... }` ou `503` com `"status": "unavailable"`. O campo `version` vem de `GIT_SHA`, se definida, ou `null`.

O Worker só consome a fila `essay-correction` quando `AI_PROMPT_VERSION` está definida e registrada em `src/infrastructure/ai/prompts/`, onde hoje há a versão `enem-v1`. As filas `projections`, `mock-exam-processing`, `account-deletion` e `notifications` têm consumidor.

## Testes

`npm test` roda os testes de `test/`:

- `test/api`, `test/application`, `test/infrastructure` e `test/workers`: testes unitários e de caso de uso, com portas em memória (`test/support/memory-store.ts`) ou adaptadores isolados.
- `test/integration`: testes com PostgreSQL e Redis reais e IA falsa.

Os testes de integração só rodam com `TEST_DATABASE_URL` e `TEST_REDIS_URL`. Sem elas, são pulados. Eles recriam os esquemas e esvaziam o Redis, então use somente instâncias descartáveis. O job `backend` do `.github/workflows/ci.yml` roda `npm run typecheck`, `npm run lint` e `npm test` com PostgreSQL 18 e Redis 8.2 descartáveis.

## Estrutura

```text
backend/
├── Dockerfile              # imagem de produção (node:24.22-bookworm-slim, CMD da API)
├── .dockerignore
├── drizzle.config.ts       # drizzle-kit: esquema em src/infrastructure/persistence/schema.ts, schemas write e read
├── eslint.config.js
├── tsconfig.json
├── vitest.config.ts
├── migrations/
│   ├── 0000_initial_schema.sql   # esquemas write e read
│   └── 0001_database_roles.sql   # papéis aprova_api e aprova_worker, com GRANT
├── src/
│   ├── api/                # Fastify: server.ts, errors.ts, routes/ (commands, queries, auth, health)
│   ├── application/        # casos de uso: commands/, queries/, events/, auth/, ports/
│   ├── bootstrap/          # composition roots (api, worker, relay, migrate) e scripts operacionais
│   ├── domain/             # regras puras (essay/quota-period.ts)
│   ├── infrastructure/     # persistence/, queue/, ai/, auth/, push/, observability/, content/, storage/, essay-sample/
│   └── workers/            # account-deletion/, essay-correction/, mock-exam-processing/, notifications/, projections/, relay/
└── test/                   # api, application, infrastructure, workers, integration, support
```

Cada pasta de `src/` tem um `README.md` com as regras de importação. Resumo: `domain` não importa nada fora de si; `application` não importa `infrastructure`, `api`, `workers` nem bibliotecas de fila, IA ou banco; `api` e `workers` não importam `infrastructure`; só `bootstrap` liga tudo. A tabela completa está em [`docs/ARQUITETURA.md`](../docs/ARQUITETURA.md) (§10.3).

## Docker

O `Dockerfile` usa `node:24.22-bookworm-slim`, define `NODE_ENV=production` e recebe `GIT_SHA` como `ARG`, que vira `GIT_SHA` no ambiente. O `CMD` inicia a API. O `.github/workflows/backend-image.yml` constrói a imagem e passa `GIT_SHA=${{ github.sha }}`. A operação da VM, o Compose de produção e os segredos são responsabilidade do DevOps e estão em [`docs/IMPLEMENTACAO-DEVOPS.md`](../docs/IMPLEMENTACAO-DEVOPS.md) e em [`infra/README.md`](../infra/README.md).

## Referências

- [`docs/ARQUITETURA.md`](../docs/ARQUITETURA.md): decisões, fluxos e regras de dependência.
- [`docs/IMPLEMENTACAO-BACKEND.md`](../docs/IMPLEMENTACAO-BACKEND.md): guia do Back-End, com variáveis (§18) e estado da implementação (§21).
- [`docs/VARIAVEIS-DE-AMBIENTE.md`](../docs/VARIAVEIS-DE-AMBIENTE.md): tabela de variáveis.
