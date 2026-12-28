#!/usr/bin/env bash
# Teste de ponta a ponta local: o código do app contra a pilha de produção do compose.yml (API, relay, Worker,
# PostgreSQL, Redis e Caddy), com armazenamento S3 e emissor de login de teste. Com "carga", mede a mesma pilha
# presa a 2 CPUs. Ver infra/e2e/README.md.
#
#   ./infra/e2e/rodar.sh [carga]
#
# Com E2E_ACERVO=<pasta>, publica um acervo de verdade em vez do inventado, gera o pacote do app a partir dele e
# roda app/acervo.e2e.js. A pasta tem uma subpasta por prova ou tema, no formato do content:check, e pode ter um
# assuntos.json. Nada dela entra no repositório.
#
# Variáveis opcionais: E2E_MANTER=1 deixa a pilha no ar; E2E_SEM_BUILD=1 reaproveita a imagem; E2E_BUILD_ARGS são
# repassados ao docker build; E2E_S3_COMPOSE troca o armazenamento de teste por um servidor S3 (ver README). Os
# segredos são gerados a cada execução em infra/e2e/.tmp, que o Git ignora.
set -euo pipefail

[ -z "${E2E_ACERVO:-}" ] || E2E_ACERVO="$(cd "$E2E_ACERVO" && pwd)"
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME=aprova-e2e
export COMPOSE_FILE="compose.yml:e2e/compose.e2e.yml${E2E_S3_COMPOSE:+:$E2E_S3_COMPOSE}"
export IMAGE_TAG=e2e
MODO="${1:-fluxos}"
ACERVO=(1 4 0)
[ "$MODO" = fluxos ] || E2E_ACERVO=""
if [ "$MODO" = carga ]; then
  export COMPOSE_FILE="$COMPOSE_FILE:e2e/compose.carga.yml"
  # Dez provas de 90 questões, para as listas e as provas terem o tamanho das de verdade.
  ACERVO=(10 90 1200)
fi
IMAGEM="ghcr.io/gwbr-technologies/aprovaai-backend:e2e"
TMP="e2e/.tmp"

passo() { printf '\n== %s\n' "$1"; }
segredo() { openssl rand -hex 32; }

# O que foi gerado por contêineres pode pertencer a outro usuário; por isso a limpeza não exige sucesso total.
rm -rf "$TMP" 2>/dev/null || true
mkdir -p "$TMP/secrets" "$TMP/certs" "$TMP/carga"
chmod 777 "$TMP/carga"

passo "Segredos e certificados descartáveis"
E2E_S3_CHAVE="e2e$(openssl rand -hex 8)"
E2E_S3_SEGREDO="$(segredo)"
export E2E_S3_CHAVE E2E_S3_SEGREDO
PG="$(segredo)"; REDIS="$(segredo)"; API="$(segredo)"; WORKER="$(segredo)"; RELAY="$(segredo)"
# Chave da equipe para ler os relatos; a API só recebe o SHA-256 dela.
EQUIPE="$(segredo)"
EQUIPE_HASH="$(printf '%s' "$EQUIPE" | openssl dgst -sha256 | awk '{print $NF}')"
printf '%s' "$PG" >"$TMP/secrets/postgres_password"
printf '%s' "$REDIS" >"$TMP/secrets/redis_password"
segredo | tr -d '\n' >"$TMP/secrets/postgres_monitor_password"
chmod 644 "$TMP"/secrets/*_password
cat >"$TMP/secrets/common.env" <<FIM
NODE_ENV=production
LOG_LEVEL=info
METRICS_PORT=9464
REDIS_URL=redis://:$REDIS@redis:6379
JWT_SECRET=$(segredo)
JWT_ISSUER=aprovaai-api
JWT_AUDIENCE=aprovaai-app
GOOGLE_CLIENT_IDS=e2e.apps.googleusercontent.com
APPLE_CLIENT_ID=com.gwbrtechnologies.aprovaai
ESSAY_MONTHLY_LIMIT=5
FIM
armazenamento="STORAGE_ENDPOINT=https://s3.e2e.internal
STORAGE_REGION=us-east-1
STORAGE_ACCESS_KEY_ID=$E2E_S3_CHAVE
STORAGE_SECRET_ACCESS_KEY=$E2E_S3_SEGREDO"
printf 'TEAM_API_KEYS=e2e:%s\n' "$EQUIPE_HASH" >"$TMP/secrets/api.env"
printf 'APPLE_WEB_CLIENT_ID=e2e.web.apple\nPORT=3000\nNODE_EXTRA_CA_CERTS=/certs/bundle.pem\nDATABASE_URL=postgres://aprova_api_login:%s@postgres:5432/aprovaai\n%s\nPHOTO_BUCKET_NAME=aprovaai-fotos\nCONTENT_BUCKET_NAME=aprovaai-provas\n' \
  "$API" "$armazenamento" >>"$TMP/secrets/api.env"
# IA simulada: sem chave da OpenAI, e o Worker recusa a simulação se algo aqui parecer produção.
printf 'NODE_ENV=development\nNODE_EXTRA_CA_CERTS=/certs/bundle.pem\nDATABASE_URL=postgres://aprova_worker_login:%s@127.0.0.1:5432/aprovaai\nAI_FAKE_URL=http://127.0.0.1:4010/v1\nAI_PROMPT_VERSION=enem-v1\nAI_MODEL=ia-simulada\nAI_TIMEOUT_MS=60000\nAI_PRICE_INPUT_PER_M=1\nAI_PRICE_CACHED_INPUT_PER_M=1\nAI_PRICE_OUTPUT_PER_M=1\n%s\nPHOTO_BUCKET_NAME=aprovaai-fotos\n' \
  "$WORKER" "$armazenamento" >"$TMP/secrets/worker.env"
printf 'DATABASE_URL=postgres://aprova_relay_login:%s@postgres:5432/aprovaai\n' "$RELAY" >"$TMP/secrets/relay.env"
printf 'DATABASE_URL=postgres://aprova_admin:%s@postgres:5432/aprovaai\n' "$PG" >"$TMP/secrets/migrate.env"
printf '%s\nCONTENT_BUCKET_NAME=aprovaai-provas\n' "$armazenamento" >"$TMP/secrets/acervo.env"
printf 'API_DOMAIN=api.e2e.internal\nACME_EMAIL=e2e@exemplo.invalid\nWEB_GOOGLE_CLIENT_ID=e2e.apps.googleusercontent.com\nWEB_APPLE_CLIENT_ID=e2e.web.apple\nWEB_PUBLISHER_NAME=Equipe de "teste"\nWEB_SUPPORT_EMAIL=duvidas@exemplo.invalid\n' >"$TMP/secrets/caddy.env"

(
  cd "$TMP/certs"
  openssl req -x509 -newkey rsa:2048 -nodes -days 7 -subj '/CN=Autoridade de teste E2E' -keyout ca.key -out ca.pem 2>/dev/null
  openssl req -newkey rsa:2048 -nodes -subj '/CN=www.googleapis.com' -keyout idp.key -out idp.csr 2>/dev/null
  printf 'subjectAltName=DNS:www.googleapis.com,DNS:appleid.apple.com\n' >idp.ext
  openssl x509 -req -in idp.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 7 -extfile idp.ext -out idp.pem 2>/dev/null
  chmod 644 idp.key idp.pem ca.pem
)

if [ -z "${E2E_SEM_BUILD:-}" ]; then
  passo "Imagem do backend"
  # shellcheck disable=SC2086
  docker build -q ${E2E_BUILD_ARGS:-} -t "$IMAGEM" ../backend >/dev/null
fi

passo "Pilha limpa: proxy, armazenamento, login de teste, banco e fila"
docker compose --profile ferramentas down -v --remove-orphans >/dev/null 2>&1 || true
docker compose up -d --quiet-pull caddy s3 idp postgres redis
for _ in $(seq 1 60); do
  docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt "$TMP/certs/caddy.pem" >/dev/null 2>&1 && break
  sleep 1
done
cat "$TMP/certs/ca.pem" "$TMP/certs/caddy.pem" >"$TMP/certs/bundle.pem"
chmod 644 "$TMP/certs/bundle.pem"

passo "Migrações e logins do banco"
docker compose run --rm -T migrate </dev/null | tail -1
SECRETS_DIR="$TMP/secrets" ./scripts/create-db-logins.sh
docker compose up -d api worker relay ia
for _ in $(seq 1 90); do
  [ "$(docker inspect --format '{{.State.Health.Status}}' "$(docker compose ps -q api)")" = healthy ] && break
  sleep 2
done

# Comandos de apoio na imagem do backend, com as bibliotecas dela.
apoio() { docker compose run --rm -T --no-deps -v "$PWD/e2e/apoio:/app/e2e:ro" "$@" </dev/null; }

passo "Armazenamento e acervo de exemplo"
for _ in $(seq 1 30); do
  apoio api node e2e/buckets.mjs >/dev/null 2>&1 && break
  sleep 2
done
apoio api node e2e/buckets.mjs
conteudo() { # pasta no host, depois o comando do content.ts
  local pasta="$1"
  shift
  docker compose run --rm -T --no-deps -v "$pasta:/acervo:ro" -v "$PWD/$TMP/carga:/carga" acervo \
    node src/bootstrap/content.ts "$@" --database aprovaai </dev/null | tail -2
}
publicar() {
  conteudo "$1" import /acervo --by ana
  conteudo "$1" review /acervo --by bia
  conteudo "$1" publish /acervo
}
if [ -n "${E2E_ACERVO:-}" ]; then
  [ ! -f "$E2E_ACERVO/assuntos.json" ] || conteudo "$E2E_ACERVO" topics /acervo/assuntos.json
  for arquivo in "$E2E_ACERVO"/*/content.json; do
    publicar "${arquivo%/content.json}"
  done
else
  apoio -v "$PWD/$TMP/carga:/carga" api node e2e/acervo.mjs /carga "${ACERVO[@]}"
  for pasta in "$TMP"/carga/*/; do
    publicar "$PWD/${pasta%/}"
  done
fi

if [ "$MODO" = carga ]; then
  # shellcheck source=carga/medir.sh
  . e2e/carga/medir.sh
  if [ -z "${E2E_MANTER:-}" ]; then
    docker compose --profile ferramentas down -v --remove-orphans >/dev/null 2>&1 || true
  fi
  exit 0
fi

passo "Aluno de teste com Premium"
SUB="aluno-$(openssl rand -hex 4)"
USER_ID="$(apoio api node e2e/entrar.mjs "$SUB" | tail -1)"
docker run --rm --network "container:$(docker compose ps -q postgres)" -e NODE_ENV=test \
  -e DATABASE_URL="postgres://aprova_api_login:$API@127.0.0.1:5432/aprovaai" "$IMAGEM" \
  node src/bootstrap/test-premium.ts grant "$USER_ID" 2030-01-01T00:00:00Z

passo "Código do app contra a pilha"
resultado=0
opcoes=(-e E2E_SUB="$SUB" -e E2E_USER_ID="$USER_ID" -e E2E_TEAM_KEY="$EQUIPE")
comando='node node_modules/jest/bin/jest.js -c infra/e2e/app/jest.config.js --ci'
if [ -n "${E2E_ACERVO:-}" ]; then
  conteudo "$E2E_ACERVO" pack /carga/pacote.json
  # O pacote passa pelo mesmo programa que o prepara no build do app.
  opcoes+=(-e E2E_PACOTE=/tmp/pacote -e CONTENT_PACK_FILE=/carga/pacote.json -v "$PWD/$TMP/carga:/carga:ro" -v "$E2E_ACERVO:/acervo:ro")
  comando="node -e \"import('/repo/infra/pacote/preparar.mjs').then((m) => m.preparePack({ root: '/tmp/pacote', env: process.env }))\" && $comando"
fi
docker compose run --rm -T --no-deps "${opcoes[@]}" aparelho sh -c "$comando" </dev/null || resultado=1

passo "Conferência no servidor depois da exclusão"
sql() { docker compose exec -T postgres psql -U aprova_admin -d aprovaai -At -c "$1" </dev/null; }
# O id dele não pode sobrar em linha nenhuma, de nenhuma tabela, inclusive as criadas depois deste script. A única
# exceção prevista (§13.3 do guia do backend) são os dois eventos da exclusão, que o relay apaga em 7 dias.
restos=0
for tabela in $(sql "SELECT table_schema || '.' || table_name FROM information_schema.tables WHERE table_schema IN ('write','read') ORDER BY 1"); do
  excecao=""
  [ "$tabela" = write.outbox ] && excecao="AND event_type NOT IN ('AccountDeletionRequested', 'AccountDeleted')"
  n="$(sql "SELECT count(*) FROM $tabela AS linha WHERE linha::text LIKE '%$USER_ID%' $excecao")"
  [ "$n" = 0 ] || { echo "sobrou: $tabela ($n)"; restos=$((restos + n)); }
done
fotos="$(apoio api node e2e/listar-fotos.mjs "essays/$USER_ID/" | tail -1)"
echo "linhas com o aluno excluído: $restos; fotos dele no armazenamento: $fotos"
[ "$restos" = 0 ] && [ "$fotos" = 0 ] || resultado=1
if [ -z "${E2E_ACERVO:-}" ]; then
  pela_web="$(sql "SELECT count(*) FROM write.users WHERE provider_sub = 'maca-$SUB'")"
  echo "conta excluída pela web que sobrou: $pela_web"
  [ "$pela_web" = 0 ] || resultado=1
fi

if [ -z "${E2E_MANTER:-}" ]; then
  docker compose --profile ferramentas down -v --remove-orphans >/dev/null 2>&1 || true
  # O pacote gerado de um acervo de verdade não fica para trás.
  rm -f "$TMP/carga/pacote.json"
fi
[ "$resultado" = 0 ] && echo "PONTA A PONTA: passou" || echo "PONTA A PONTA: falhou"
exit "$resultado"
