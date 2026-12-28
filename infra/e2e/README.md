# Teste de ponta a ponta local

Roda o código do app (`src/`) contra a pilha do `infra/compose.yml`: Caddy com HTTPS, API, relay, Worker,
PostgreSQL e Redis, com um armazenamento de teste, a IA simulada do backend e um emissor de login de teste. Não
usa conta, chave nem serviço real.

## Como rodar

Na raiz do repositório:

```bash
npm ci                     # o teste usa as dependências do app que estão na máquina
./infra/e2e/rodar.sh
```

Precisa de Docker com Compose 2.24 ou mais novo (`!reset` e `!override`) e de `openssl`.

| Variável | Uso |
| --- | --- |
| `E2E_MANTER=1` | Deixa a pilha no ar depois do teste, para olhar os logs |
| `E2E_SEM_BUILD=1` | Reaproveita a imagem `aprovaai-backend:e2e` |
| `E2E_BUILD_ARGS` | Argumentos a mais para o `docker build` (proxy ou imagem base própria) |
| `E2E_S3_COMPOSE` | Arquivo de Compose que troca o armazenamento de teste por um servidor S3 (contrato abaixo) |
| `E2E_ACERVO` | Pasta com um acervo de verdade para rodar no lugar do inventado (abaixo) |

### Armazenamento

`apoio/s3-falso.mjs` guarda os objetos na memória e atende o que o backend usa, mas **não confere assinatura nem
credencial**. Para testar com um servidor S3 de verdade, `E2E_S3_COMPOSE` aponta para um arquivo que redefine o
serviço `s3`: HTTP na porta 9000 da rede `web`, chave `E2E_S3_CHAVE` com o segredo `E2E_S3_SEGREDO` (gerados a cada
execução), endereçamento por caminho, POST com política assinada e nenhuma porta publicada.

## O que é testado

`app/fluxo.e2e.js`, em ordem:

1. Login com a Apple e logout.
2. Login com o Google, sessão guardada no aparelho e renovação do token.
3. Questões no app: o pacote do build vem vazio e o acervo chega por `GET /v1/content/changes`.
4. Treino: responde com o acervo do aparelho, envia pelo outbox e lê o progresso e o desempenho.
5. Simulado: baixa a imagem da prova, responde, envia e lê o resultado e o histórico.
6. Relato de problema: envia pelo outbox um erro numa questão e um comentário, e os lê com a chave da equipe, sem
   identificação do aluno. Um token de aluno não abre essa consulta.
7. Redação por foto: aceite do uso de IA, envio das páginas, correção, resultado, cota e fotos apagadas.
8. Exclusão da conta: aparelho limpo, fotos apagadas (inclusive uma enviada sem o comando), relatos apagados e conta
   nova no login.
9. Exclusão pela web: a página e a configuração dela saem do Caddy, e as regras de `infra/web/` apagam, com a
   audiência da web, a conta criada com a Apple no passo 1.

No fim, o `rodar.sh` confere que o identificador do aluno excluído não sobrou em nenhuma tabela nem no bucket das
fotos. A exceção são os dois eventos da exclusão no outbox, que o relay apaga em 7 dias.

## Rodada com um acervo de verdade

```bash
E2E_ACERVO=/caminho/do/acervo ./infra/e2e/rodar.sh
```

A pasta tem uma subpasta por prova ou tema, no formato do `content:check`, e pode ter um `assuntos.json`. O
`rodar.sh` importa, revisa e publica tudo na pilha de teste, gera o pacote com `content:pack`, prepara-o como no
build do app e roda `app/acervo.e2e.js`: o pacote abre sem conexão com todas as questões liberadas, o servidor não
tem nada além dele, e o simulado dos dois dias do ano mais recente baixa as imagens e fecha pelo gabarito.

Serve para conferir um acervo antes de publicar. **Nada dele entra no repositório**: a pasta é montada só para
leitura, e o pacote gerado fica em `.tmp/`, fora do Git, e é apagado no fim (a não ser com `E2E_MANTER=1`).

## Teste de carga

```bash
./infra/e2e/rodar.sh carga
```

Sobe a mesma pilha presa a 2 CPUs (os processos do servidor) e usa outras 2 para gerar carga e imitar o que fica
fora da VM: precisa de uma máquina com 4 CPUs. Publica 10 provas de 90 questões inventadas, cria 5 mil alunos e roda
os cenários de `carga/carga.mjs`: `leitura`, `acervo`, `resposta` e `redacao`. Cada degrau sai numa linha JSON com os
pedidos atendidos e a demora (p50, p95, p99 em ms); no fim, o consumo máximo de cada contêiner.

| Variável | Uso |
| --- | --- |
| `E2E_CENARIOS` | Só alguns cenários, por exemplo `"leitura resposta"` |
| `E2E_REDACOES` | Quantas redações no lote (padrão 12) |

Os resultados de referência e o que eles não dizem estão em `docs/IMPLEMENTACAO-DEVOPS.md`, §3.4.

## O que o teste não prova

- Telas e módulos nativos: câmera, SecureStore, SQLite, arquivos e login são imitados em `app/mocks/`.
- A qualidade da correção: as notas da IA simulada são inventadas.
- O armazenamento da Oracle: a assinatura, as permissões e o ciclo de vida não são conferidos.
- O login real do Google e da Apple, o envio de push e a revogação do acesso na Apple.
- A arquitetura ARM64 e o certificado público do Caddy.

## Como o teste se separa da produção

`compose.e2e.yml` troca os segredos de `/opt/aprova/secrets` por outros gerados em `.tmp/` (fora do Git), não
publica portas e usa o projeto `aprova-e2e`. O Worker e a IA simulada dividem a rede do PostgreSQL porque o Worker
só aceita a simulação com o banco e o servidor em `127.0.0.1`. O Caddyfile é o de produção, com um endereço a mais
para o armazenamento.
