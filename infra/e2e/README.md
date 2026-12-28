# Teste de ponta a ponta local

Roda o código do app (`src/`) contra a pilha do `infra/compose.yml`: Caddy com HTTPS, API, relay, Worker,
PostgreSQL e Redis, com um armazenamento S3 local, a IA simulada do backend e um emissor de login de teste. Não
usa conta, chave nem serviço real.

## Como rodar

Na raiz do repositório:

```bash
npm ci                     # o teste usa as dependências do app que estão na máquina
E2E_S3_COMPOSE=/caminho/s3.yml ./infra/e2e/rodar.sh
```

Precisa de Docker com Compose 2.24 ou mais novo (`!reset` e `!override`) e de `openssl`.

| Variável | Uso |
| --- | --- |
| `E2E_S3_COMPOSE` | Obrigatória. Arquivo de Compose com o serviço `s3` (contrato abaixo) |
| `E2E_MANTER=1` | Deixa a pilha no ar depois do teste, para olhar os logs |
| `E2E_SEM_BUILD=1` | Reaproveita a imagem `aprovaai-backend:e2e` |
| `E2E_BUILD_ARGS` | Argumentos a mais para o `docker build` (proxy ou imagem base própria) |

### O serviço de armazenamento

O servidor S3 fica num arquivo à parte, fora do repositório. O serviço precisa: chamar-se `s3`, atender HTTP na
porta 9000 na rede `web`, aceitar a chave `E2E_S3_CHAVE` com o segredo `E2E_S3_SEGREDO` (gerados a cada execução),
aceitar endereçamento por caminho e o POST com política assinada, e não publicar portas.

## O que é testado

`app/fluxo.e2e.js`, em ordem:

1. Login com a Apple e logout.
2. Login com o Google, sessão guardada no aparelho e renovação do token.
3. Treino: lista as questões publicadas, envia respostas pelo outbox e lê o progresso e o desempenho.
4. Questões no app: baixa o acervo por `GET /v1/content/changes`.
5. Simulado: baixa a imagem da prova, responde, envia e lê o resultado e o histórico.
6. Redação por foto: aceite do uso de IA, envio das páginas, correção, resultado, cota e fotos apagadas.
7. Exclusão da conta: aparelho limpo, fotos apagadas (inclusive uma enviada sem o comando) e conta nova no login.

No fim, o `rodar.sh` confere que o identificador do aluno excluído não sobrou em nenhuma tabela nem no bucket das
fotos. A exceção são os dois eventos da exclusão no outbox, que o relay apaga em 7 dias.

## O que o teste não prova

- Telas e módulos nativos: câmera, SecureStore, SQLite, arquivos e login são imitados em `app/mocks/`.
- A qualidade da correção: as notas da IA simulada são inventadas.
- O armazenamento e as permissões da Oracle: no teste há uma chave só, com acesso a tudo.
- O login real do Google e da Apple, o envio de push e a revogação do acesso na Apple.
- A arquitetura ARM64 e o certificado público do Caddy.

## Como o teste se separa da produção

`compose.e2e.yml` troca os segredos de `/opt/aprova/secrets` por outros gerados em `.tmp/` (fora do Git), não
publica portas e usa o projeto `aprova-e2e`. O Worker e a IA simulada dividem a rede do PostgreSQL porque o Worker
só aceita a simulação com o banco e o servidor em `127.0.0.1`. O Caddyfile é o de produção, com um endereço a mais
para o armazenamento.
