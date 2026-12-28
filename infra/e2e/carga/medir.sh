# shellcheck shell=bash
# Parte de ../rodar.sh: roda com a pilha no ar e usa as variáveis e a função passo dele.
sql() { docker compose exec -T postgres psql -U aprova_admin -d aprovaai -At -c "$1" </dev/null; }
fila() {
  docker compose exec -T redis sh -c 'redis-cli --no-auth-warning -a "$(cat /run/secrets/redis_password)" eval "
    local n = 0
    for _, q in ipairs({\"projections\", \"mock-exam-processing\", \"essay-correction\", \"notifications\"}) do
      n = n + redis.call(\"llen\", \"bull:\"..q..\":wait\") + redis.call(\"llen\", \"bull:\"..q..\":active\") + redis.call(\"zcard\", \"bull:\"..q..\":prioritized\")
    end
    return n" 0' </dev/null
}

passo "Alunos da carga (5 mil, com Premium)"
sql "INSERT INTO write.users (id, provider, provider_sub) SELECT gen_random_uuid(), 'google', 'carga-' || n FROM generate_series(1, 5000) AS n" >/dev/null
sql "INSERT INTO write.entitlements (user_id, plan) SELECT id, 'PREMIUM' FROM write.users WHERE provider_sub LIKE 'carga-%'" >/dev/null
sql "SELECT id FROM write.users WHERE provider_sub LIKE 'carga-%'" >"$TMP/carga/alunos.txt"

# Consumo de cada contêiner a cada poucos segundos, para dizer o que satura primeiro.
AMOSTRAS="$TMP/carga/consumo.txt"
amostrar() {
  while true; do
    docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}' | sed "s/^/$(cat "$TMP/carga/fase") /" >>"$AMOSTRAS"
    sleep 2
  done
}
echo ocioso >"$TMP/carga/fase"
amostrar &
AMOSTRADOR=$!
trap 'kill "$AMOSTRADOR" 2>/dev/null || true' EXIT
sleep 15

gerar() { docker compose run --rm -T --no-deps carga node /e2e/carga/carga.mjs "$@" </dev/null; }

for cenario in ${E2E_CENARIOS:-leitura acervo resposta redacao}; do
  echo "$cenario" >"$TMP/carga/fase"
  passo "Carga: $cenario"
  case "$cenario" in
    redacao)
      # Quinze segundos por chamada de IA: a transcrição e a correção de uma redação levam meio minuto.
      docker compose exec -T worker node -e "fetch('http://127.0.0.1:4010/scenario',{method:'PUT',body:JSON.stringify({transcription:{outcome:'ok',delayMs:15000},correction:{outcome:'ok',delayMs:15000}})}).then(r=>process.exit(r.ok?0:1))" </dev/null
      gerar redacao "${E2E_REDACOES:-12}" 8
      ;;
    *) gerar "$cenario" ;;
  esac
  inicio=$(date +%s)
  while [ "$(sql 'SELECT count(*) FROM write.outbox WHERE published_at IS NULL')" != 0 ] || [ "$(fila)" != 0 ]; do
    sleep 2
    [ $(($(date +%s) - inicio)) -lt 600 ] || break
  done
  echo "fila interna zerada $(($(date +%s) - inicio)) s depois do fim da carga; eventos por publicar: $(sql 'SELECT count(*) FROM write.outbox WHERE published_at IS NULL')"
done

passo "Consumo máximo por contêiner (CPU de um núcleo = 100%; o servidor tem 200%)"
awk '
  { fase = $1; nome = $2; sub(/^aprova-e2e-/, "", nome); sub(/-run-.*/, "", nome); sub(/-1$/, "", nome); cpu = $3 + 0; mem = $4 + 0; if ($4 ~ /GiB/) mem *= 1024; if ($4 ~ /KiB/) mem /= 1024
    k = fase " " nome; if (cpu > c[k]) c[k] = cpu; if (mem > m[k]) m[k] = mem }
  END { for (k in c) printf "%s cpu=%.0f%% mem=%.0fMiB\n", k, c[k], m[k] }
' "$AMOSTRAS" | sort
