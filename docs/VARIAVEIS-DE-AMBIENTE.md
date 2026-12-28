# Variáveis de ambiente

Este documento lista as variáveis de ambiente do Aprova.AI: nome, onde são lidas, se são obrigatórias, o padrão ou um exemplo fictício e o arquivo de origem. Os valores reais nunca entram no repositório, nos logs nem nesta documentação. Os exemplos abaixo são placeholders como `<...>`.

As fontes são o código (`src/`, `backend/src/bootstrap/`, `backend/src/infrastructure/`, `infra/`), os arquivos de exemplo (`.env.example` e `infra/env/*.example`) e o §18 do [guia de Back-End](IMPLEMENTACAO-BACKEND.md). Quando o código e o guia divergem, a coluna "Observação" diz qual é a diferença.

## Regras gerais

- **Aplicativo (Expo):** as variáveis `EXPO_PUBLIC_*` são embutidas no bundle, então são públicas. Ponha o valor em `.env.local` na raiz, a partir de `.env.example`. O `.gitignore` já ignora `.env*.local`.
- **Servidor (VM de produção):** cada grupo de variáveis fica em `/opt/aprova/secrets/<nome>.env`, com modo `600`, copiado de `infra/env/<nome>.env.example`. O `infra/compose.yml` carrega esses arquivos com `env_file`.
- **Desenvolvimento local do backend:** defina as variáveis no shell. Não grave valores reais em arquivo versionado.
- **Segredos em arquivo:** as senhas do PostgreSQL, do Redis e do monitor não são variáveis. O `infra/compose.yml` os lê como Docker secrets, de `/opt/aprova/secrets/postgres_password`, `/opt/aprova/secrets/redis_password` e `/opt/aprova/secrets/postgres_monitor_password`.
- **Senhas dentro de URL:** gere com `openssl rand -hex 32`. Base64 usa `/` e `+`, que quebram a URL (`infra/env/common.env.example`).

## Aplicativo (Expo)

Lidas por `process.env` no código de `src/`. Fonte: `.env.example`.

| Variável | Onde é lida | Obrigatória? | Padrão ou exemplo | Observação |
| --- | --- | --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | `src/core/api/http.ts:6` | Sim, na prática | `https://api.exemplo.com` | Sem ela a URL base fica vazia. `src/core/api/client.ts` exige HTTPS e lança erro se a URL não começar com `https://`. |
| `EXPO_PUBLIC_GOOGLE_CLIENT_ID` | `src/core/api/provider-sign-in.ts:6` | Só para o login com Google | `<id-do-cliente-web-do-Google>` | Sem ela, `getGoogleIdToken` lança `SignInUnavailableError`. Identificador público. |

## Backend (processos Node)

Lidas em `backend/src/bootstrap/` por `requireEnv`, `optionalEnv`, `intEnv`, `numberEnv` e `requirePositiveInt`, definidos em `backend/src/bootstrap/env.ts`. Uma obrigatória ausente faz o processo parar na partida, citando só o nome.

| Variável | Onde é lida | Obrigatória? | Padrão ou exemplo | Arquivo de origem | Observação |
| --- | --- | --- | --- | --- | --- |
| `NODE_ENV` | `backend/src/bootstrap/local-only.ts:6` | Não | `production` (`backend/Dockerfile:11`) | Imagem Docker | Só libera a IA imitada com `development` ou `test` (`backend/src/bootstrap/ai.ts`). |
| `PORT` | `api.ts:164` | Não | `3000` | `infra/env/api.env.example` | Porta HTTP da API, em `0.0.0.0`. |
| `LOG_LEVEL` | `api.ts:67`, `relay.ts:13`, `worker.ts:38` | Não | `info` | `infra/env/common.env.example` | Nível do pino. O padrão está em `backend/src/infrastructure/observability/logger.ts`. |
| `DATABASE_URL` | `api.ts:69`, `relay.ts:16`, `worker.ts:41`, `migrate.ts:10` | Sim | `postgres://<usuario>:<senha>@<host>:5432/<banco>` | `api.env`, `worker.env`, `relay.env`, `migrate.env` (um por processo) | Um papel de banco por processo. As migrações rodam com o papel dono dos esquemas (`migrate.env.example`). |
| `REDIS_URL` | `api.ts:71`, `relay.ts:15`, `worker.ts:40` | Sim | `redis://:<senha>@<host>:6379` | `infra/env/common.env.example` | Com senha. |
| `JWT_SECRET` | `api.ts:89` | Sim | `<segredo gerado com openssl>` | `infra/env/common.env.example` | Segredo. O §18 pede pelo menos 32 bytes. ⚠️ A confirmar: o código não valida o tamanho. |
| `JWT_ISSUER` | `api.ts:90` | Sim | `aprovaai-api` | `infra/env/common.env.example` | Valor público sugerido. |
| `JWT_AUDIENCE` | `api.ts:91` | Sim | `aprovaai-app` | `infra/env/common.env.example` | Valor público sugerido. |
| `GOOGLE_CLIENT_IDS` | `api.ts:95` | Sim | `<id-1>,<id-2>` | `infra/env/common.env.example` | Lista separada por vírgula. Valores públicos. |
| `APPLE_CLIENT_ID` | `api.ts:96` | Sim | `<client-id-da-Apple>` | `infra/env/common.env.example` | Valor público. |
| `ESSAY_MONTHLY_LIMIT` | `api.ts:78` | Não | `5` | `infra/env/common.env.example` (linha 16, com `5`) | Cota mensal de correções. Decisão do produto em 27/12/2026: 5 correções por mês, e o código já usa esse valor. |
| `ESSAY_DAILY_SUBMISSIONS` | `api.ts:81` | Não | `10` | Não está nos exemplos | Limite diário de envios de redação. |
| `ESSAY_MONTHLY_FAILED_LIMIT` | `api.ts:82` | Não | `10` | Não está nos exemplos | Limite mensal de envios que falharam. |
| `ESSAY_IMAGE_MAX_BYTES` | `api.ts:85` | Não | `8388608` (8 MiB) | Não está nos exemplos | Tamanho máximo de cada foto da redação. |
| `ESSAY_MAX_PAGES` | `api.ts:106` | Não | `4` | Não está nos exemplos | Número máximo de fotos (páginas) de uma redação. |
| `GIT_SHA` | `api.ts:108`, `backend/Dockerfile:18` | Não | `<sha do commit>` | Não está nos exemplos | Aparece em `version` no `/readyz`. O workflow `.github/workflows/backend-image.yml:44` passa `GIT_SHA=${{ github.sha }}` como build-arg. |
| `METRICS_PORT` | `api.ts:165`, `relay.ts:34`, `worker.ts:141` | Não | `9464` | `infra/env/common.env.example` | Porta interna de métricas. O Caddy nunca a publica. |
| `OPENAI_API_KEY` | `backend/src/bootstrap/ai.ts` | Só com `AI_PROMPT_VERSION` definida | `<chave da IA>` | `infra/env/worker.env.example` | **Segredo.** Existe só no ambiente do Worker. |
| `AI_MODEL` | `worker.ts:120` | Só com `AI_PROMPT_VERSION` definida | `<identificador do modelo>` | `infra/env/worker.env.example` | Identificador confirmado em `docs/ARQUITETURA.md`, §14. O §7 cita o nome `gpt-6.1-terra`, da página de preços da OpenAI. |
| `AI_TIMEOUT_MS` | `worker.ts:117` | Só com `AI_PROMPT_VERSION` definida | `120000` (proposta do guia) | `infra/env/worker.env.example` | Precisa ser menor que o `stop_grace_period` do Worker, de 150 s (`infra/compose.yml:62`). |
| `AI_PRICE_INPUT_PER_M` | `backend/src/bootstrap/ai.ts:43` | Só com `AI_PROMPT_VERSION` definida | `<preço por milhão de tokens de entrada>` | `infra/env/worker.env.example` | Sem ela, o Worker para com erro. O §18 cita 1,00 em 30/10/2026: confira antes de usar. |
| `AI_PRICE_CACHED_INPUT_PER_M` | `backend/src/bootstrap/ai.ts:44` | Só com `AI_PROMPT_VERSION` definida | `<preço por milhão de tokens de entrada em cache>` | `infra/env/worker.env.example` | Mesma regra. O §18 cita 0,05 em 30/10/2026. |
| `AI_PRICE_OUTPUT_PER_M` | `backend/src/bootstrap/ai.ts:45` | Só com `AI_PROMPT_VERSION` definida | `<preço por milhão de tokens de saída>` | `infra/env/worker.env.example` | Mesma regra. O §18 cita 5,00 em 30/10/2026. |
| `AI_PROMPT_VERSION` | `worker.ts:113` | Não, mas sem ela a fila `essay-correction` não é consumida | `<versão registrada>` | `infra/env/worker.env.example` | Precisa existir em `essayCorrectionPrompts` (`backend/src/infrastructure/ai/prompts/essay-correction.prompt.ts`). Hoje há a versão `enem-v1`. |
| `AI_MONTHLY_BUDGET_USD` | `worker.ts:87` | Não | Vazio | `infra/env/worker.env.example` | Só alimenta a métrica `ai_monthly_budget_usd`. O freio orçamentário depende de aprovação (§18 do guia). |
| `ESSAY_WORKER_CONCURRENCY` | `worker.ts:134` | Não | `2` | `infra/env/worker.env.example` | Proposta inicial, a calibrar. |
| `ESSAY_RATE_LIMIT_PER_MIN` | `worker.ts:134` | Não | Vazio: o Worker não recebe limite de taxa | `infra/env/worker.env.example` | Proposta inicial, a calibrar. |
| `EXPO_ACCESS_TOKEN` | `worker.ts:73` | Não | `<token de acesso da Expo>` | Não está nos exemplos | **Segredo.** Só o Worker lê, para o envio de push (fila `notifications`). |
| `SENTRY_DSN` | Nenhum código a lê | Não | `<dsn-do-projeto>` | `infra/env/common.env.example` | ⚠️ A confirmar: o §18 diz que entra com o Sentry no B6. O código ainda não a lê. |
| `TEST_DATABASE_URL` | `backend/test/integration/*.test.ts` | Só para testes de integração | `postgres://<usuario>:<senha>@localhost:5432/<banco-de-teste>` | `.github/workflows/ci.yml` (job `backend`) | Só instâncias descartáveis: os testes recriam os esquemas. Sem a variável, os testes são pulados. |
| `TEST_REDIS_URL` | `backend/test/integration/*.test.ts` | Só para testes de integração | `redis://localhost:6379` | `.github/workflows/ci.yml` (job `backend`) | Só instância descartável: os testes esvaziam o Redis. |

## Infraestrutura (Compose, Caddy, Alloy e backup)

Fonte: `infra/`. Os scripts de implantação estão em `infra/scripts/` e as unidades do systemd em `infra/systemd/`.

| Variável | Onde é lida | Obrigatória? | Padrão ou exemplo | Arquivo de origem | Observação |
| --- | --- | --- | --- | --- | --- |
| `API_DOMAIN` | `infra/Caddyfile:10` | Sim | `api.<seu-dominio>` | `infra/env/caddy.env.example` | Domínio público da API. |
| `ACME_EMAIL` | `infra/Caddyfile:6` | Sim | `ops@<seu-dominio>` | `infra/env/caddy.env.example` | E-mail do certificado Let's Encrypt. |
| `ACME_CA` | `infra/Caddyfile:7` | Não | Padrão: produção do Let's Encrypt | `infra/env/caddy.env.example` | Descomente só para depurar com o ambiente de testes, e remova depois. |
| `IMAGE_TAG` | `infra/compose.yml:13` | Não | `production` | Não está nos exemplos | Fixa um commit específico no rollback (`docs/IMPLEMENTACAO-DEVOPS.md`, §11.4). |
| `GRAFANA_METRICS_URL` | `infra/observability/config.alloy` | Sim, para o Alloy | `<url de escrita de métricas>` | `infra/env/alloy.env.example` | Valores vindos do assistente de integração do Grafana Cloud. |
| `GRAFANA_METRICS_USER` | `infra/observability/config.alloy` | Sim, para o Alloy | `<id numérico da instância de métricas>` | `infra/env/alloy.env.example` | |
| `GRAFANA_LOGS_URL` | `infra/observability/config.alloy` | Sim, para o Alloy | `<url de escrita de logs>` | `infra/env/alloy.env.example` | |
| `GRAFANA_LOGS_USER` | `infra/observability/config.alloy` | Sim, para o Alloy | `<id numérico da instância de logs>` | `infra/env/alloy.env.example` | |
| `GRAFANA_CLOUD_TOKEN` | `infra/observability/config.alloy` | Sim, para o Alloy | `<token de acesso>` | `infra/env/alloy.env.example` | **Segredo.** Criado no Grafana Cloud com escopo de escrita. ⚠️ A confirmar: a configuração do Alloy não foi validada com o binário (`docs/IMPLEMENTACAO-DEVOPS.md`, §21). |
| `METRICS_PORT` (Alloy) | `infra/observability/config.alloy` | Não | `9464` | `infra/env/alloy.env.example` | Mesma porta do `common.env`. |
| `BACKUP_RCLONE_REMOTE` | `infra/scripts/backup.sh:15` (uso em `:83`) | Não | `<remoto-rclone>:<pasta>` | `infra/env/backup.env.example` | Cópia fora da VM. Sem ela, o script não copia para fora. A configuração do remoto fica no `rclone` da VM, nunca no repositório. |

## Ambiente de desenvolvimento do Compose

`infra/compose.dev.yml` define o PostgreSQL 18.6 e o Redis 8.2 de desenvolvimento, com as credenciais de desenvolvimento escritas no próprio arquivo. Essas credenciais valem só para o ambiente descartável local. Elas não entram em staging nem em produção, e não são copiadas aqui.

## Conferência

- Para cada variável acima, o nome e a linha foram conferidos com `git grep` contra o código e os arquivos de exemplo na branch `development` (commit `36b3eff`). Quando a linha mudou, a referência foi atualizada.
- Os nomes das variáveis de backend foram conferidos também pela ordem de falha na partida de `api.ts`, `worker.ts`, `relay.ts` e `migrate.ts`.
- Não há valor real neste documento. Se encontrar um valor real em arquivo versionado, avise o DevOps.
