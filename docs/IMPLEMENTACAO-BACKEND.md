# Implementação Back-End — Aprova.AI

Guia para a equipe de API, Workers e dados. Reúne tudo o que é preciso saber para implementar o backend: decisões, pilha, estrutura de `backend/`, modelo de dados, idempotência, o comando `SubmitEssay` com Premium e cota, outbox transacional, filas BullMQ, Workers e integração com a IA, projeções, API HTTP, autenticação, observabilidade, segurança, testes e ordem de implementação. Deriva de `docs/ARQUITETURA.md`; em caso de divergência, o documento de arquitetura prevalece.

## Sumário

1. [Base comum a todas as equipes](#1-base-comum-a-todas-as-equipes)
2. [Ponto de partida e responsabilidades do back-end](#2-ponto-de-partida-e-responsabilidades-do-back-end)
3. [Pilha tecnológica proposta](#3-pilha-tecnológica-proposta)
4. [Estrutura de `backend/` e regras de dependência](#4-estrutura-de-backend-e-regras-de-dependência)
5. [Modelo de dados](#5-modelo-de-dados)
6. [Idempotência de comandos](#6-idempotência-de-comandos)
7. [O comando `SubmitEssay`: Premium, cota e gravação](#7-o-comando-submitessay-premium-cota-e-gravação)
8. [Outbox transacional e relay](#8-outbox-transacional-e-relay)
9. [Filas BullMQ e Workers](#9-filas-bullmq-e-workers)
10. [Worker de correção de redação e integração com a IA](#10-worker-de-correção-de-redação-e-integração-com-a-ia)
11. [Projeções e lado de leitura](#11-projeções-e-lado-de-leitura)
12. [API HTTP](#12-api-http)
13. [Autenticação e identidade](#13-autenticação-e-identidade)
14. [Plano Premium: `EntitlementPort`](#14-plano-premium-entitlementport)
15. [Observabilidade](#15-observabilidade)
16. [Segurança e LGPD](#16-segurança-e-lgpd)
17. [Testes](#17-testes)
18. [Variáveis de ambiente](#18-variáveis-de-ambiente)
19. [Ordem de implementação e critérios de aceite](#19-ordem-de-implementação-e-critérios-de-aceite)
20. [Checklist de entrega e pendências](#20-checklist-de-entrega-e-pendências)
21. [Estado da implementação](#21-estado-da-implementação)

## 1. Base comum a todas as equipes

Este capítulo é idêntico nos três guias de implementação (Front-End, Back-End e DevOps). Ele existe para que nenhuma equipe dependa de ler o guia da outra para entender o produto, as decisões, o recurso Premium, os contratos e os custos.

### 1.1 O produto e o objetivo da arquitetura

O Aprova.AI é um aplicativo para Android e iOS, feito com Expo e TypeScript, para estudo para o Enem, a Fuvest e outros vestibulares brasileiros, com correção e apoio por IA (GPT 6.1 - Terra). O objetivo técnico é duplo: o app nunca trava e nenhuma atividade em segundo plano se perde.

Para isso o sistema separa o que o aluno faz na tela (comandos, que mudam estado e respondem na hora) do que o sistema processa nos bastidores (eventos, fila e Workers, onde mora a IA) e do que o aluno consulta (modelos de leitura, eventualmente consistentes). Quando o aluno envia uma redação, a API responde `202 Accepted` em milissegundos, o app mostra “Redação recebida com sucesso!” e um Worker corrige a redação sem risco de timeout da API.

### 1.2 Estado de partida verificado em 30/10/2026

| Item | Valor verificado |
| --- | --- |
| Expo, React Native, React | `expo ~57.0.24`, `react-native 0.86.3`, `react 19.2.3` |
| TypeScript | `~6.0.3`, modo estrito (`tsconfig.json` estende `expo/tsconfig.base`) |
| Entrada do app | `index.ts` na raiz (`registerRootComponent`), que importa `src/app/App.tsx` (uma tela vazia) |
| Scripts do `package.json` | Somente `start`, `android`, `ios` e `web`. **Não existem** scripts de lint, verificação de tipos nem testes |
| Backend e infraestrutura | Não há código. Existem somente `README.md` de camada em `backend/src/*`, `contracts/`, `src/features/` e `src/core/` |
| Repositório | `GWBR-Technologies/Aprova.AI`, **público**, branches `master` e `development` |
| `.gitignore` | Cobre `.env*.local`, mas **não** `.env`; deve ser corrigido antes do primeiro uso de variáveis de ambiente |
| Dependências de runtime hoje | Apenas `expo`, `expo-status-bar`, `react` e `react-native` |

Duas observações que importam para todos. Primeiro, as regras do projeto citam `npm run lint` como o comando de qualidade, mas esse script não existe no `package.json`; a proposta P8 (§1.5) cria o script, e até lá nenhuma equipe pode afirmar que o lint passou. Segundo, como o repositório é público, tudo o que for versionado, inclusive este guia e os logs da integração contínua, é visível a qualquer pessoa: segredos, chaves e dados de alunos nunca entram nele.

### 1.3 Regras do projeto que valem para todos

- Baseie decisões no código e na configuração existentes, não em suposições sobre o produto. Declare uma suposição somente quando ela afetar o resultado; se a escolha alterar escopo, dados de medição ou risco para o usuário, peça direção.
- Mudanças enxutas: altere só os arquivos necessários, não refatore código vizinho, remova apenas o que a própria mudança tornou obsoleto e não crie abstração para um único uso.
- Não adicione dependência sem aprovação explícita. As propostas do §1.5 estão listadas justamente para serem aprovadas uma a uma.
- Não invente dados de produto: banco de questões, notas, correções, rubricas, preços e textos de marketing vêm do produto. Quando faltar o requisito, pare e peça.
- Siga os padrões existentes (React Native, componentes temáticos, arquivos específicos de plataforma) e os tokens de `src/constants/theme.ts`, que nasce no primeiro uso.
- Comentários explicam decisões, restrições e comportamento não óbvio; não há comentários TODO.
- Informe sempre os comandos executados, os resultados, as limitações e as plataformas que não puderam ser verificadas. Não afirme que algo funciona sem evidência da validação correspondente.
- Não leia, imprima, altere nem versione segredos, `.env` ou `.npmrc`. Não use comandos destrutivos (`rm -rf`, `git clean`, `git reset --hard`, push forçado).
- Commits seguem o padrão `(tipo): Frase no passado`, por exemplo `(docs): Adicionado README.md completo e estruturado desta fase inicial`, com um commit por assunto. Mensagens de commit e descrições de PR não mencionam ferramentas de assistência nem coautoria.
- Qualquer mudança de decisão ou de estrutura atualiza `docs/ARQUITETURA.md`, o `README.md`, os guias e os PDFs, na ordem do §13 do documento de arquitetura.

### 1.4 Decisões já tomadas

| Id | Decisão |
| --- | --- |
| D1 | Arquitetura geral: Event-Driven Architecture + CQRS. |
| D2 | Fila: BullMQ + Redis, atrás de uma porta única (`QueuePort`); SQS+SNS e RabbitMQ são alternativas. |
| D3 | Comandos respondem de imediato (`202 Accepted`); o trabalho pesado roda em Workers. |
| D4 | O app mantém um outbox local e envia cada comando com chave de idempotência (`commandId`). |
| D5 | O servidor grava estado e mensagem de saída na mesma transação (outbox transacional) e um relay publica na fila. |
| D6 | A IA só é chamada por Workers, atrás de `AiPort`. |
| D7 | Repositório único: app Expo na raiz, `backend/` e `contracts/`, sem workspaces nesta fase. |
| D8 | O lado de leitura é eventualmente consistente; a interface mostra estados explícitos. |
| D9 | Correção de redação por IA é exclusiva do plano `PREMIUM`, com 5 correções por mês (§1.6). |
| D10 | Todo recurso precisa de opção gratuita; custo só com aprovação explícita, exceto a IA (§1.8). |
| D11 | Hospedagem inicial na Oracle Cloud Always Free com Docker Compose; migração planejada para o Render (pago). |
| D12 | Lançamento em Android e iOS; as contas de desenvolvedor da Apple e do Google já existem e as licenças ficam fora do orçamento. |
| D13 | O domínio existente (Hostinger) serve a API por um subdomínio `api.` apontado para o servidor. |

### 1.5 Propostas que aguardam aprovação

Estas propostas são o caminho gratuito que os guias assumem. Cada uma só vira decisão depois de aprovada; até lá, ninguém instala o pacote nem cria o recurso. Todos os pacotes citados são de código aberto (licenças verificadas no registro do npm em 30/10/2026).

| Id | Proposta | Custo |
| --- | --- | --- |
| P1 | Autenticação: login com Google e com Apple (OIDC); a API valida o token do provedor e emite JWT de acesso curto e refresh token rotativo. Sem senha e sem e-mail transacional. | US$ 0 |
| P2 | Banco: PostgreSQL 18 (suporte até 14/11/2030) em uma instância, com os esquemas `write` e `read` separados. | US$ 0 |
| P3 | Backend: Node.js 24 LTS executando TypeScript nativamente (sem etapa de build), Fastify 5, Drizzle ORM com `pg`, BullMQ 6 com `ioredis`, `zod` 4 (só no backend), `pino`, `prom-client` e o SDK `openai`. | US$ 0 (exceto a IA) |
| P4 | Canal de eventos para o app: consulta periódica com intervalo crescente, com push do Expo como aviso sem dados pessoais. | US$ 0 |
| P5 | App: Expo Router, TanStack Query, `expo-sqlite`, `expo-secure-store`, `expo-notifications`, `@react-native-community/netinfo`, `expo-crypto`, `@react-native-google-signin/google-signin` e `expo-apple-authentication`. | US$ 0 |
| P6 | `contracts/` continua só com tipos; o backend valida com `zod` e garante a compatibilidade com os tipos em tempo de compilação. D7 permanece como está. | US$ 0 |
| P7 | Testes: Vitest no backend; `jest-expo` e `@testing-library/react-native` no app. | US$ 0 |
| P8 | Scripts `lint` e `typecheck` na raiz e em `backend/` (ESLint com `eslint-config-expo` no app). | US$ 0 |
| P9 | Observabilidade: Sentry (plano gratuito) para erros e Grafana Cloud (plano gratuito) para métricas e logs. | US$ 0 |
| P10 | Entrega: GitHub Actions (repositório público), GitHub Container Registry e EAS Build no plano gratuito. | US$ 0 |

A coluna de custo vale enquanto o uso ficar dentro dos limites gratuitos do §1.8. Se algum limite for ultrapassado, a equipe responsável avisa antes, com o valor estimado.

### 1.6 Recurso Premium e cota de correção de redação (D9)

Esta é uma regra de produto que atravessa as três equipes.

**Regra.** Apenas usuários com plano `PREMIUM` ativo podem enviar redação para correção por IA, e cada um tem direito a 5 correções por mês. A regra é aplicada pelo servidor no comando `SubmitEssay`; o app apenas reflete o resultado.

**Premissas a confirmar com o produto** (nenhuma foi definida na conversa de arquitetura):

- A janela da cota é o mês corrido (do dia 1 às 23h59 do último dia) no fuso `America/Sao_Paulo`, e não 30 dias móveis.
- O plano que não é Premium chama-se `FREE` nos contratos; o nome de exibição é decisão do produto.
- Uma correção já aceita é concluída mesmo que o usuário perca o Premium durante o processamento; novos envios passam a ser rejeitados.
- A cota consumida pertence ao mês em que a redação foi aceita, mesmo que o Worker termine no mês seguinte.

**Como a cota é consumida.** A reserva e a gravação da redação ocorrem na mesma transação do comando. O servidor mantém um contador por usuário e por mês e o incrementa com um `UPDATE` condicional que só tem efeito se o valor atual for menor que o limite. Se nenhuma linha for afetada, a cota acabou. Isso é atômico mesmo com envios simultâneos em dois aparelhos.

| Situação | Resultado | Cota |
| --- | --- | --- |
| Usuário sem plano Premium envia redação | `403` e `PREMIUM_REQUIRED`; o app mostra a oferta do Premium. Nada é gravado. | Não consome |
| Premium com a cota esgotada | `403` e `ESSAY_QUOTA_EXCEEDED` com `limit`, `used` e `resetsAt`. Nada é gravado. | Não consome |
| Premium com cota disponível | `202`; a redação e a mensagem de saída são gravadas. | Consome 1 |
| Mesmo `commandId` reenviado (rede ruim) | `202` idêntico ao primeiro. | Não consome de novo |
| Correção termina em falha permanente (`EssayCorrectionFailed`) | O app mostra a falha e a ação de reenviar. | Devolve 1, na mesma transação que grava a falha |
| Texto de até 7 linhas (`TOO_SHORT`) | `EssayCorrected` com nota zero. | Devolve 1, na mesma transação que grava o resultado |
| Outra nota zero, como fuga ao tema | `EssayCorrected` com nota zero. | Mantém o 1 consumido |
| Falha transitória que acaba corrigindo após novas tentativas | `EssayCorrected`. | Mantém o 1 consumido |
| Virada de mês com a correção em andamento | A correção conclui normalmente. | Fica no mês da submissão |

**Limites de envio (aprovados em 27/12/2026).** No máximo 10 envios por mês podem terminar sem gastar a cota, somando falhas e `TOO_SHORT`: eles não custam ao aluno, mas custam chamadas de IA. Os que estão em processamento entram na conta. Há também um limite de 10 envios em 24 horas. Nos dois casos a resposta é `429` e `RATE_LIMITED`, com `details.failedLimit` e `details.resetsAt` ou com `details.dailyLimit`.

**O que a interface precisa mostrar.** Para o usuário Premium, quantas correções restam no mês e quando renovam (`used`, `limit` e `resetsAt` vêm da consulta de direitos, §1.7). Para quem não é Premium, a oferta do Premium no ponto de envio da redação; o texto e o preço dependem do produto e não são inventados aqui. Em ambos os casos a informação vem do servidor, nunca de contagem local.

**Testes exigidos para esta regra** (back-end, com apoio do front-end nas telas): usuário sem Premium; Premium com 0, 4 e 5 usos; duas submissões simultâneas com 4 usos (apenas uma passa); reenvio do mesmo `commandId`; falha permanente devolvendo a cota; virada de mês em `America/Sao_Paulo` (por exemplo 31/10 às 23h59 e 01/11 às 00h00 no horário de Brasília); e perda do Premium durante o processamento.

**Em aberto (§1.8 e §14 do documento de arquitetura).** O Premium é vendido só pelas lojas, por mês ou por ano, sem teste grátis (decidido em 28/12/2026). A arquitetura isola isso atrás da `EntitlementPort`: o backend só pergunta “qual é o plano deste usuário agora?”. Enquanto a fonte real não existir, nenhuma equipe deve criar um mecanismo de concessão de Premium por conta própria. A única exceção é o comando de operador para desenvolvimento e teste do §14, que não roda em produção e ainda espera a aprovação do produto.

### 1.7 Contratos entre o app e o backend

Todos os contratos moram em `contracts/` como **tipos** (sem lógica e sem código executável) e são a única fonte de verdade do formato. Um contrato novo só entra com aprovação.

**Comandos.** `POST /v1/commands/<nome-em-kebab-case>` com o corpo abaixo. O sucesso é sempre `202`.

```ts
// contracts/commands/command-envelope.ts (somente tipos)
export type CommandEnvelope<TPayload> = {
  commandId: string; // UUID v4 gerado no app; é a chave de idempotência
  issuedAt: string;  // ISO 8601 em UTC
  payload: TPayload;
};

export type CommandAccepted = {
  commandId: string;
  status: 'accepted';
  receivedAt: string; // ISO 8601 em UTC
};

// contracts/commands/submit-essay.command.ts
export type SubmitEssayPayload = {
  essayId: string; // UUID gerado no app, o mesmo usado no envio das páginas
  themeId: string; // UUID de um tema publicado
  pageCount: number; // de 1 ao máximo aceito pelo servidor; as páginas são 1..pageCount
};
```

**Comandos iniciais** (§5 do documento de arquitetura): `AnswerQuestion`, `RecordRoutineProgress`, `SubmitEssay` e `CompleteMockExam`. Os campos de cada payload estão em `contracts/commands/`; nenhuma equipe inventa campo de negócio.

- `AnswerQuestion` leva `questionId`, `selectedOption` e `answerKeyVersion`, a versão do gabarito que a tela usou. Questão não publicada, alternativa ou versão inexistente respondem `400 VALIDATION_FAILED`.
- `CompleteMockExam` leva a prova, a língua estrangeira, o início, o fim e as respostas. Uma prova retirada ainda é aceita, porque o aluno pode tê-la feito sem conexão.

**Consultas.** `GET /v1/...`; toda resposta traz `asOf` (ISO 8601 em UTC) com o instante da última projeção aplicada.

| Consulta | Rota | Resposta (resumo) |
| --- | --- | --- |
| `GetEssay` | `GET /v1/essays/{essayId}` | `status` (`processing`, `completed`, `failed`), `themeId`, `transcript` e `result` (`EssayResult`) quando concluída, `failure` quando falhou, `asOf`; `404` enquanto a projeção ainda não foi aplicada |
| `GetEssayList` | `GET /v1/me/essays?before=&limit=` | `items` com `essayId`, `status`, `failure` e `createdAt`, da mais recente para a mais antiga; `nextBefore` e `asOf`. Mesma paginação de `GetMockExamHistory` |
| `GetEntitlements` | `GET /v1/me/entitlements` | `plan` (`FREE` ou `PREMIUM`) e `essayQuota` (`limit`, `used`, `resetsAt`) ou `null` quando não há direito, `asOf` |
| `GetConsents` | `GET /v1/me/consents` | Por finalidade: `requiredVersion`, `granted` (aceite vigente dessa versão) e o último registro, `asOf` |
| `GetPerformanceSummary` | `GET /v1/me/performance` | Questões respondidas e acertos por área e matéria, simulados, redações, foco e `reviewDueCount`, `asOf`; tudo zerado enquanto não há dados. Sem nota estimada |
| `GetQuestionProgress` | `GET /v1/me/question-progress?after=&limit=` | Por questão já respondida: a última resposta e o estado da revisão, só com identificadores; `nextAfter` e `asOf` |
| `GetStudyStreak` | `GET /v1/me/study-streak` | Dias seguidos de estudo (`current`), recorde (`longest`), o que foi feito hoje e os últimos 7 dias, `asOf`; tudo zerado enquanto não há estudo |
| `GetMockExamHistory` | `GET /v1/me/mock-exams` | Histórico de simulados, `asOf` |
| `GetMockExamResult` | `GET /v1/mock-exams/{mockExamId}` | `status` e `MockExamResult` (acertos, total, por área, anuladas, erros com a resposta certa, tempo gasto e `recalculated`), `asOf` |
| `GetEssayThemeList` | `GET /v1/essay-themes?exam=` | Temas publicados do vestibular, do mais recente para o mais antigo, `asOf` |
| `GetEssayTheme` | `GET /v1/essay-themes/{themeId}` | Instruções, textos de apoio liberados, `supportTextsOmitted`, fonte e crédito, `asOf`; `404` para tema retirado |
| `GetExamPaperList` | `GET /v1/exam-papers?exam=` | Só provas completas, que podem ser feitas como simulado, `asOf` |
| `GetExamPaperQuestions` | `GET /v1/exam-papers/{paperId}/questions` | Prova e questões nas duas línguas, sem gabarito nem explicação, `asOf` |
| `GetContentAsset` | `GET /v1/content-assets/{assetId}` | O arquivo da imagem, PNG ou JPEG, de um item publicado; `304` com `If-None-Match`; `404` depois da retirada (§9.9) |
| `GetPracticeQuestions` | `GET /v1/questions?exam=&area=&topicId=&after=&limit=` | Questões com gabarito, sem as anuladas; `nextAfter` e `asOf` |
| `GetTopicList` | `GET /v1/topics?exam=&subject=` | Temas de estudo com alguma questão disponível, `asOf` |
| `GetTeamFeedback` | `GET /v1/team/feedback?since=&until=&reason=&questionId=&after=&limit=` | Só para a equipe, com chave própria (§12.5): relatos do mais recente para o mais antigo, sem dizer quem é o aluno; `nextAfter` e `asOf` |
| `GetContentChanges` | `GET /v1/content/changes?since=&schema=&after=&limit=` | Provas, questões e temas que mudaram desde a revisão `since`, com gabarito, e os identificadores retirados; `reset`, `revision`, `nextAfter` e `asOf` (§9.11) |

O `result` da redação é o `EssayResult` de `contracts/queries/essay-result.ts` (§10.4). O estado `received` do app é do **outbox local** (a API respondeu `202`); no servidor, uma redação aceita já está `processing`, e logo depois do `202` a consulta pode devolver `404` porque a projeção é assíncrona. O app trata esse `404` transitório como “em processamento”.

**Erros.** Toda resposta de erro tem o mesmo corpo, que nunca expõe detalhes internos:

```ts
export type ApiError = {
  code: ErrorCode;
  message: string;        // texto compreensível para o aluno
  correlationId: string;  // igual ao commandId quando houver
  details?: Record<string, unknown>;
};
```

| Status | `code` | Quando | O app deve |
| --- | --- | --- | --- |
| 400 | `VALIDATION_FAILED` | Corpo, parâmetro ou cabeçalho inválido | Marcar o comando como falho e mostrar a correção necessária |
| 401 | `UNAUTHENTICATED` | Token ausente, inválido ou expirado | Renovar o token; se falhar, pedir novo login |
| 403 | `PREMIUM_REQUIRED` | Plano sem direito à correção | Mostrar a oferta do Premium; não reenviar |
| 403 | `ESSAY_QUOTA_EXCEEDED` | Cota mensal esgotada (`limit`, `used`, `resetsAt`) | Informar quando renova; não reenviar |
| 409 | `COMMAND_ID_CONFLICT` | Mesmo `commandId` com payload diferente | Tratar como bug; registrar e não reenviar |
| 429 | `RATE_LIMITED` | Excesso de requisições | Reenviar depois de `Retry-After` |
| 500 | `INTERNAL_ERROR` | Falha inesperada | Reenviar com intervalo crescente |
| 503 | `SERVICE_UNAVAILABLE` | Dependência fora do ar | Reenviar com intervalo crescente |

Regra de reenvio do outbox: reenviar erros de rede, `408`, `429` e `5xx`; nunca reenviar os demais `4xx`, que são permanentes e terminam o comando como `failed`.

**Autenticação.** `POST /v1/auth/login` (`{ provider, idToken }`, com `provider` igual a `google` ou `apple`), `POST /v1/auth/refresh` e `POST /v1/auth/logout` são endpoints HTTP síncronos, fora do modelo de comandos, porque devolvem tokens e não `202`. O login devolve `{ accessToken, accessTokenExpiresAt, refreshToken }`. Dependem da proposta P1.

**Comando técnico.** `RegisterPushToken` (`{ token }`, idempotente por token) não faz parte do conjunto inicial; foi aprovado em 27/12/2026. O app o envia de novo a cada login. Ao sair, `POST /v1/auth/logout` aceita o campo opcional `pushToken`, que tira o aparelho da lista de avisos da conta.

**Aviso por push.** O push do Expo é só um aviso para o app consultar de novo. O corpo é `{ type, aggregateId, correlationId }`, com `type` igual a `EssayCorrected`, `EssayCorrectionFailed` ou `MockExamProcessed`. Nunca carrega texto de redação, nota ou dado pessoal.

**Evolução.** As rotas são versionadas por prefixo (`/v1`). Mudança compatível (campo opcional novo) não muda a versão; mudança incompatível cria `/v2` e mantém `/v1` até o último app que a usa sair de circulação.

### 1.8 Custos e recursos gratuitos (D10)

Regra do projeto: toda decisão deve ter opção gratuita, exceto a IA. A tabela abaixo lista cada recurso, o limite gratuito consultado em 30/10/2026 nas páginas oficiais, o que acontece ao passar dele e o custo por 1.000 usuários quando faz sentido. Itens marcados com † vêm de conhecimento anterior e não foram reverificados nesta data.

| Recurso | Limite gratuito | Custo ao ultrapassar | Por 1.000 usuários |
| --- | --- | --- | --- |
| Oracle Cloud Always Free (D11) | VM Ampere A1 (2 OCPU e 12 GB no total, conforme a página consultada), 2 VMs AMD micro (1 GB cada), 200 GB de disco, 10 TB/mês de saída | Passar a Pay As You Go; o que fica dentro do Always Free segue sem cobrança | US$ 0 (carga a validar em teste) |
| GitHub Actions e repositório | Uso gratuito para repositório público | Repositório privado tem créditos incluídos limitados; consultar antes de privatizar | US$ 0 |
| GitHub Container Registry † | Gratuito para pacotes públicos | Não verificado | US$ 0 |
| EAS Build (plano Free) | 15 builds Android e 15 iOS por mês, fila de baixa prioridade | Starter US$ 19/mês (US$ 45 de crédito de build); Production US$ 199/mês (US$ 225) | US$ 0 |
| EAS Update (opcional) | 1.000 usuários ativos por mês | Starter inclui 3.000 e Production 50.000; acima, preço por uso (valor não publicado na página) | US$ 0 até 1.000 usuários ativos |
| Sentry (plano Developer) | 5 mil erros, 1 usuário, 30 dias de histórico | Team: US$ 29/mês (US$ 26 no plano anual) | US$ 0 |
| Grafana Cloud (plano Free) | 10 mil séries de métricas, 50 GB de logs, 50 GB de traces, 3 usuários, 14 dias de retenção | Pro a partir de US$ 19/mês mais uso | US$ 0 |
| HTTPS (Let's Encrypt pelo Caddy) † | Gratuito | — | US$ 0 |
| Login com Google e com Apple † | Gratuito (a Apple exige a conta de desenvolvedor, que já existe) | — | US$ 0 |
| Push do Expo | A documentação consultada não informa preço nem limites | Confirmar antes de depender em volume | A confirmar |
| Credenciais de push do Android (Firebase) † | Projeto Firebase gratuito | — | US$ 0 |
| Domínio e DNS (D13) | Domínio já existente na Hostinger | — | US$ 0 |
| Contas Apple e Google Play (D12) | Já existem; licenças fora do orçamento | — | Fora do escopo |
| Render (rota de migração) | Redis gratuito de 25 MB sem persistência em disco: incompatível com o BullMQ | Web US$ 7/mês, Postgres US$ 6/mês (1 GB), Key Value US$ 10/mês (256 MB), total US$ 23/mês; Worker separado não verificado | ≈ US$ 0,023 por usuário/mês (US$ 23 a cada 1.000) |

**Custo da IA (GPT 6.1 - Terra), único custo que cresce por usuário.** Preços por 1 milhão de tokens na página oficial de preços da OpenAI (modelo `gpt-6.1-terra`, camada padrão): entrada US$ 1,00; entrada em cache US$ 0,05; saída US$ 5,00; gravação em cache de 30 minutos US$ 1,25; de 12 horas US$ 2,50. A mesma página mostra uma segunda linha para o modelo com metade desses valores, que parece ser a camada flex ou batch (o rótulo não está explícito, por isso não é usada nas contas).

As quantidades de tokens abaixo são **estimativas de arquitetura, não medições**. O número de tokens por imagem no modelo escolhido não foi confirmado. Cada redação faz duas chamadas, e a tabela assume o teto de uso (todos usam as 5 correções do mês, ou seja, 5.000 por 1.000 assinantes Premium):

| Passo | Entrada e saída | Custo por redação | Custo por mês a cada 1.000 assinantes Premium |
| --- | --- | --- | --- |
| Transcrição de uma página | 3.000 e 1.000 | US$ 0,0080 | US$ 40,00 |
| Correção | 4.000 e 1.500 | US$ 0,0115 | US$ 57,50 |
| Total | 7.000 e 2.500 | US$ 0,0195 | **US$ 97,50** |

O custo por assinante fica em cerca de US$ 0,10 por mês no cenário base. Com os 10 envios sem gasto de cota permitidos (§1.6), chega a cerca de US$ 0,30, sem contar novas tentativas. Para estimar o custo por mil usuários totais, multiplique pela fração de assinantes: com 10% de Premium, US$ 9,75 a cada 1.000 usuários; com 25%, US$ 24,38. O prefixo das instruções pode sair do cache: escrever custa 25% a mais que a entrada comum e cada leitura economiza cerca de 95%, então basta uma leitura a cada quatro escritas para valer a pena. Todos os números serão substituídos pelo consumo real registrado pelo Worker (tabela `ai_usage`, guia do Back-End) logo nas primeiras semanas.

**Custos que dependem do Premium e ainda não foram decididos.** Se o Premium for vendido pelas lojas, as comissões consultadas hoje são: Apple 15% no Small Business Program (receita de até US$ 1 milhão no ano anterior); Google Play 15% sobre assinaturas nos mercados que não estão entre os de estrutura nova (a página lista Austrália, Espaço Econômico Europeu, Japão, Reino Unido e EUA com 10% mais 5% de cobrança). Se for usado o RevenueCat para gerir assinaturas, a página informa que não há cobrança até US$ 2.500 de receita mensal rastreada e 1% acima disso (a página não esclarece se o 1% incide só sobre o excedente). Se o Premium precisa ou não usar a cobrança das lojas depende das diretrizes de cada loja e deve ser confirmado antes de implementar. Nada disso está aprovado: o item segue em aberto (§14 do documento de arquitetura).

### 1.9 Glossário

| Termo | Significado |
| --- | --- |
| Comando | Intenção do aluno de mudar o estado; verbo no imperativo (`SubmitEssay`). Responde `202`, nunca o resultado. |
| Consulta | Leitura de um modelo de leitura; nunca muda estado; devolve `asOf`. |
| Evento | Fato já ocorrido e imutável, nomeado no passado (`EssaySubmitted`). |
| `commandId` | UUID gerado no app; chave de idempotência e `correlationId` de toda a cadeia. |
| Outbox local | Fila de comandos pendentes no aparelho, enviada quando houver conexão. |
| Outbox transacional | Tabela do servidor gravada na mesma transação do estado; um relay publica na fila. |
| Relay | Processo que lê o outbox transacional e publica no BullMQ. |
| Worker | Processo sem servidor HTTP que consome uma fila (correção de redação, simulados, projeções). |
| Projeção (read model) | Tabela desnormalizada atualizada por eventos, usada só por consultas. |
| `asOf` | Instante da última projeção aplicada; indica o possível atraso do dado. |
| Dead-letter | Fila de mensagens que esgotaram as tentativas ou falharam de forma permanente. |
| AOF | Persistência do Redis por log de comandos, exigida pelo BullMQ em produção. |
| Premium | Plano com direito à correção de redação por IA (5 por mês). |
| MAU | Usuários ativos por mês (base de cobrança do EAS Update). |

### 1.10 Fontes consultadas em 30/10/2026

Preços, limites e versões deste guia vêm das páginas oficiais abaixo. Quem for implementar deve reconferi-las, porque planos e limites mudam.

- Oracle Always Free: `docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm`.
- BullMQ: `docs.bullmq.io/guide/going-to-production`, `.../jobs/job-ids` e `.../retrying-failing-jobs`; tipos do pacote `bullmq` 6.5.2.
- Expo: `expo.dev/pricing` e `docs.expo.dev/push-notifications/overview`.
- Render: `render.com/pricing`. Sentry: `sentry.io/pricing`. Grafana: `grafana.com/pricing`.
- OpenAI: `developers.openai.com/api/docs/pricing` (linha `gpt-6.1-terra`).
- Lojas e assinaturas: `developer.apple.com/app-store/small-business-program`, `support.google.com/googleplay/android-developer/answer/112622` e `revenuecat.com/pricing`.
- Ciclo de vida: `nodejs.org/en/about/previous-releases`, `endoflife.date/postgresql` e `endoflife.date/redis`.
- Versões e licenças de pacotes: registro do npm, consultado em 30/10/2026.

## 2. Ponto de partida e responsabilidades do back-end

O backend está implementado do marco B0 ao B4, com as consultas do §11 e a observabilidade básica do §15; o que foi feito, as decisões tomadas na implementação e o que continua bloqueado estão no §21. O que depende de decisões em aberto (§20.2) só nasce depois delas.

O backend tem seis responsabilidades:

1. **Aceitar comandos** de forma idempotente e responder `202` em milissegundos, gravando estado e mensagem de saída na mesma transação (D3, D5).
2. **Aplicar a regra do Premium e da cota** no comando `SubmitEssay` (D9, §7).
3. **Publicar mensagens** com um relay do outbox para o BullMQ (§8).
4. **Processar em Workers** a correção de redação (única chamada à IA), os simulados e as projeções (D6).
5. **Servir consultas** a partir de modelos de leitura, sempre com `asOf` (D8).
6. **Não perder nada e não se repetir**: tudo é pelo menos uma vez e idempotente (§6, §9).

## 3. Pilha tecnológica proposta

Cada item é proposta (P2, P3, P6, P7 e P8, §1.5) e só entra no `backend/package.json` depois de aprovado. Versões e licenças verificadas no npm em 30/10/2026.

| Papel | Escolha | Versão atual | Licença |
| --- | --- | --- | --- |
| Runtime | Node.js 24 LTS (Krypton); as linhas 22 e 26 também estão em LTS | — | MIT |
| Linguagem | TypeScript na mesma versão do app (`~6.0.3`) | 6.0.3 | Apache-2.0 |
| HTTP | `fastify` | 5.12.7 | MIT |
| Banco | PostgreSQL 18 (suporte até 14/11/2030) | 18.6 | PostgreSQL |
| Acesso a dados | `drizzle-orm` e `drizzle-kit` com `pg` | 0.45.4, 0.31.11 e 8.23.1 | Apache-2.0, MIT e MIT |
| Fila | `bullmq` com `ioredis` | 6.5.2 e 6.0.0 | MIT |
| Redis | Redis 8.2 (segurança até 01/09/2030), com AOF | 8.2.11 | RSALv2, SSPLv1 ou AGPLv3 |
| Validação | `zod` (somente no backend) | 4.6.7 | MIT |
| Tokens | `jose` | 6.2.14 | MIT |
| Logs e métricas | `pino` e `prom-client` | 10.4.0 e 15.1.3 | MIT e Apache-2.0 |
| Segurança HTTP | `@fastify/helmet`, `@fastify/rate-limit`, `@fastify/cors` | 13.2.0, 11.2.1 e 11.3.1 | MIT |
| IA | SDK `openai` | 7.46.0 | Apache-2.0 |
| Fotos | `@aws-sdk/client-s3` e `@aws-sdk/s3-presigned-post` (aprovados em 27/12/2026) | 3.1197.0 | Apache-2.0 |
| Erros | `@sentry/node` | 11.10.0 | MIT |
| Testes | `vitest` | 5.0.5 | MIT |
| Lint | `eslint` com `typescript-eslint` | 10.14.0 | MIT |

Observações sobre a escolha:

- **Sem etapa de build.** O Node 24 executa TypeScript diretamente (remove os tipos, sem checar). A checagem de tipos é o `tsc --noEmit`. Validado em 30/10/2026 numa cópia mínima (Node 22.23.4 e TypeScript 6.0.3): o `tsc` passou com alias para `contracts/` e o Node executou o `.ts` sem aviso. Isso elimina `tsx`, `tsup` e `dist/`. O ponto precisa ser reconfirmado no Node 24 no marco B0.
- **`ioredis` é dependência par do BullMQ**, não vem junto: instale-o explicitamente.
- **O BullMQ 6.5.2 inclui um backend opcional em PostgreSQL** (`PostgresQueueBackend`, com `FOR UPDATE SKIP LOCKED` e `LISTEN/NOTIFY`). A decisão do projeto é BullMQ com Redis (D2) e este guia a segue; o backend em Postgres é uma alternativa a avaliar no futuro (eliminaria o Redis da VM), mas a página do pacote ainda se descreve como baseada em Redis e a maturidade não foi verificada.
- **O BullMQ 6.5.2 não tem opção nativa de dead-letter** (nenhum `deadLetterQueue` nas definições de tipos). A cópia para `dead-letter` é um passo explícito do Worker, como já define o §6 da arquitetura.
- **Drizzle** foi escolhido por declarar o esquema em TypeScript e gerar migrações SQL versionadas. Se a equipe preferir outro acesso a dados, o contrato é o SQL do §5, e a mudança é uma nova proposta.
- **`typescript-eslint`** é a única dependência de lint adicional do backend.

## 4. Estrutura de `backend/` e regras de dependência

```text
backend/
├── package.json            # "type": "module"; scripts do §4.2
├── tsconfig.json           # §4.3
├── eslint.config.js        # typescript-eslint + regras de importação entre camadas (§4.1)
├── drizzle.config.ts
├── migrations/             # 0000_initial_schema.sql (§5) e 0001_database_roles.sql (§16)
├── test/                   # api/, application/, infrastructure/, workers/, integration/, support/, fake-ai/ (§17.1)
└── src/
    ├── domain/
    │   └── essay/          # quota-period.ts (função pura) e seu teste
    ├── application/
    │   ├── auth/           # login, refresh e logout (HTTP síncrono, fora do modelo de comandos)
    │   ├── commands/       # accept-command.ts (idempotência) e um *.handler.ts por comando
    │   ├── queries/        # um *.handler.ts por consulta
    │   ├── events/         # essay-view.projector.ts, mock-exam-view.projector.ts
    │   ├── ports/          # ai, auth, command-log, entitlement, essay-store, logger, outbox,
    │   │                   # processed-events, queue, read-models, study-records, unit-of-work
    │   ├── errors.ts       # erros de regra traduzidos pela api
    │   └── messages.ts     # união dos eventos do catálogo + MessageDeadLettered
    ├── infrastructure/
    │   ├── auth/           # oidc.identity-provider.adapter.ts, jwt.access-token.adapter.ts
    │   ├── queue/          # bullmq.queue.adapter.ts, connections.ts
    │   ├── persistence/    # schema.ts (Drizzle), *.repository.ts, unit-of-work.ts
    │   ├── observability/  # logger.ts (pino com redact), metrics.ts (prom-client)
    │   └── ai/             # openai.ai.adapter.ts, prompts/essay-correction.prompt.ts
    ├── api/                # server.ts, errors.ts, routes/{auth,health}.routes.ts,
    │                       # routes/commands/*.ts, routes/queries/*.ts
    ├── workers/
    │   ├── essay-correction/  # essay-correction.worker.ts
    │   ├── projections/       # projections.worker.ts
    │   └── relay/             # outbox-relay.ts (relay, reconciliador e limpeza), routes.ts
    └── bootstrap/          # api.ts, worker.ts, relay.ts, migrate.ts, env.ts, shutdown.ts
```

`workers/mock-exam-processing/` corrige os simulados (§9.8). `application/billing/`, `infrastructure/billing/` e `workers/billing/` cuidam da assinatura (§14).

### 4.1 Regras de dependência (resumo do §10.3 da arquitetura)

| Camada | Pode importar | Não pode importar |
| --- | --- | --- |
| `domain` | Nada além de si | Todo o restante |
| `application` | `domain`, `contracts` | `infrastructure`, `api`, `workers`, bibliotecas de fila, IA ou banco |
| `infrastructure` | `application/ports`, `domain`, `contracts` | `api`, `workers` |
| `api` | `application`, `contracts` | `infrastructure`, `domain` |
| `workers` | `application`, `contracts` | `infrastructure`, `api` |
| `bootstrap` | Todas as camadas | — |

Só `bootstrap/` conhece adaptadores concretos: é lá que `AiPort` recebe o adaptador da OpenAI e `QueuePort` recebe o BullMQ. Handlers de comando só gravam no write store e no outbox; handlers de consulta só leem o read store (com a exceção documentada de `GetEntitlements`, §14).

### 4.2 `package.json` e scripts

```json
{
  "name": "aprovaai-backend",
  "private": true,
  "type": "module",
  "engines": { "node": ">=24" },
  "scripts": {
    "dev:api": "node --watch src/bootstrap/api.ts",
    "start:api": "node src/bootstrap/api.ts",
    "start:worker": "node src/bootstrap/worker.ts",
    "start:relay": "node src/bootstrap/relay.ts",
    "typecheck": "tsc --noEmit",
    "lint": "eslint .",
    "test": "vitest run",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "node src/bootstrap/migrate.ts"
  }
}
```

### 4.3 `tsconfig.json` (validado em 30/10/2026)

```json
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "strict": true,
    "noEmit": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "allowImportingTsExtensions": true,
    "skipLibCheck": true,
    "types": ["node"],
    "paths": { "@contracts/*": ["../contracts/*"] }
  },
  "include": ["src", "../contracts"]
}
```

### 4.4 Regras para executar TypeScript nativamente

- Todo import relativo termina em `.ts` (`import { x } from './x.ts'`).
- `erasableSyntaxOnly` proíbe `enum`, `namespace` e propriedades de parâmetro (`constructor(private x)`), porque o Node só remove tipos. Teste negativo feito: um `enum` falha no `tsc` e no Node.
- O alias `@contracts/*` só existe para o `tsc`. Como `contracts/` contém apenas tipos, todo import dele é `import type`, que é apagado antes da execução; por isso o alias não precisa existir em tempo de execução e a imagem de produção não precisa copiar `contracts/`.
- Não há aliases para `src/`: use caminhos relativos dentro de `backend/`.
- O `package.json` precisa de `"type": "module"` (sem isso o Node avisa e relê o arquivo).
- O limite da cota (5) **não** está em `contracts/`: é configuração do servidor (`ESSAY_MONTHLY_LIMIT`), e o app lê o valor pela consulta `GetEntitlements`.

## 5. Modelo de dados

Uma instância PostgreSQL com dois esquemas (P2): `write` (estado e outbox, otimizado para gravação) e `read` (projeções, otimizadas para leitura). Handlers de comando só tocam `write`; handlers de consulta só tocam `read` (exceção em §14). Papéis de banco separados reforçam isso (§16). Migrações são SQL versionado em `backend/migrations/`, geradas com o `drizzle-kit` e aplicadas por `node src/bootstrap/migrate.ts` antes de iniciar a API.

O acervo tem colunas tipadas, em `schema-content.ts` (migração `0004_content_collection`):

- `write.content_drafts`: o que o operador importou, com quem importou e quem revisou. Um rascunho nunca altera o que o aluno vê.
- `write.essay_themes`, `write.exam_papers` e `write.questions`: só o que foi publicado ou retirado. Nada é apagado.
- `write.answer_keys`: só recebe inserções. Um gabarito corrigido é uma versão nova.
- `write.practice_answers`: respostas de treino. Substitui `write.question_answers`, que continua no banco sem receber linhas.
- `read.essay_theme_view`, `read.exam_paper_view` e `read.question_view`. A linha da prova guarda a versão e continua lá depois da retirada, para que um evento atrasado não traga a prova de volta.
- `read.content_asset_view` (migração `0007_content_assets`): as imagens usadas por cada prova ou tema publicado. A retirada apaga as linhas do item.
- `read.content_revision` e `read.question_removal_view` (migração `0009_content_revision`): a revisão do acervo de provas e as questões que saíram. `read.exam_paper_view` e `read.question_view` guardam a revisão em que cada linha mudou (§9.11).
- `read.question_progress` (migração `0008_question_progress`): uma linha por aluno e questão respondida, com a última resposta e o estado da revisão (§11.1). Guarda área e matéria, para as contagens continuarem depois da retirada da prova.

A carga é feita por operador (§9.9). `write.mock_exams` guarda o `CompleteMockExamPayload` em `payload` e o `MockExamResult` em `result`.

Perfil, cronograma e foco têm colunas tipadas, em `schema-study.ts` (migração `0003_study_profile_schedule_focus`):

- `write.study_profiles`: uma linha por aluno; nulo é "ainda não informado". `exam_horizon_set_at` guarda quando o prazo da prova foi respondido, porque ele é relativo a esse dia.
- `write.study_schedules` e `write.study_schedule_blocks`: o cronograma e os blocos dele. O `block_id` vem do app e só é único dentro do cronograma do aluno.
- `write.focus_sessions`: uma linha por sessão, com `id` igual ao `commandId`. Substitui `write.routine_progress`, que continua no banco sem receber linhas; removê-la fica para uma migração de contração.
- `read.study_profile_view`, `read.study_schedule_view` e `read.focus_daily` (chave: aluno, dia e método).
- `read.study_daily` (migração `0012_study_daily`): uma linha por aluno e dia com alguma atividade, com as quantidades de questões, foco, simulados e redações (§11.1).

### 5.1 Esquema `write`

```sql
CREATE SCHEMA IF NOT EXISTS write;
CREATE SCHEMA IF NOT EXISTS read;

CREATE TABLE write.users (
  id           uuid PRIMARY KEY,
  provider     text NOT NULL CHECK (provider IN ('google', 'apple')),
  provider_sub text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_sub)
);
-- E-mail e nome não são guardados: minimização de dados até haver necessidade (LGPD).

CREATE TABLE write.refresh_tokens (
  id         uuid PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES write.users (id),
  family_id  uuid NOT NULL,
  token_hash bytea NOT NULL UNIQUE,   -- SHA-256; o token em si nunca é guardado
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE write.entitlements (
  user_id     uuid PRIMARY KEY REFERENCES write.users (id),
  plan        text NOT NULL CHECK (plan IN ('FREE', 'PREMIUM')),
  valid_until timestamptz,            -- nulo: sem expiração
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE write.subscriptions (
  user_id        uuid PRIMARY KEY REFERENCES write.users (id),
  store          text NOT NULL CHECK (store IN ('APP_STORE', 'PLAY_STORE')),
  purchase_id    text NOT NULL,        -- compra original na loja, a mesma em todas as renovações
  period         text NOT NULL CHECK (period IN ('MONTHLY', 'ANNUAL')),
  status         text NOT NULL CHECK (status IN ('active', 'grace', 'on_hold', 'pending', 'paused', 'expired', 'refunded')),
  period_ends_at timestamptz NOT NULL,
  grace_ends_at  timestamptz,
  will_renew     boolean NOT NULL,
  read_at        timestamptz NOT NULL, -- hora da leitura no provedor, que ordena as leituras
  UNIQUE (store, purchase_id)          -- uma compra é de uma conta só
);

CREATE TABLE write.command_log (
  user_id      uuid NOT NULL,
  command_id   uuid NOT NULL,
  command_type text NOT NULL,
  payload_hash bytea NOT NULL,        -- SHA-256 do payload em JSON canônico
  response     jsonb NOT NULL,        -- o 202 devolvido
  received_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, command_id)
);

CREATE TABLE write.essays (
  id             uuid PRIMARY KEY,    -- essayId gerado no app
  user_id        uuid NOT NULL REFERENCES write.users (id),
  command_id     uuid NOT NULL,
  theme_id       uuid REFERENCES write.essay_themes (id),  -- nulo só antes do envio por foto
  theme_version  integer,
  page_count     integer,
  text           text,                -- transcrição da folha, gravada pelo Worker
  status         text NOT NULL CHECK (status IN ('processing', 'completed', 'failed')),
  quota_period   text NOT NULL,       -- 'AAAA-MM' em America/Sao_Paulo
  quota_refunded boolean NOT NULL DEFAULT false,
  version        integer NOT NULL DEFAULT 1,   -- aggregateVersion
  result         jsonb,               -- EssayResult (§10.4)
  prompt_version text,
  model          text,
  failure_code   text,
  submitted_at   timestamptz,         -- envio no aparelho; nulo antes da migração 0012
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX essays_user_created ON write.essays (user_id, created_at DESC);

CREATE TABLE write.essay_quota (
  user_id uuid NOT NULL,
  period  text NOT NULL,              -- 'AAAA-MM'
  used    integer NOT NULL DEFAULT 0 CHECK (used >= 0),
  PRIMARY KEY (user_id, period)
);

CREATE TABLE write.question_answers (  -- sem uso desde write.practice_answers
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL,
  command_id  uuid NOT NULL,
  payload     jsonb NOT NULL,         -- campos finais definidos com o produto
  answered_at timestamptz NOT NULL
);

CREATE TABLE write.routine_progress (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL,
  command_id  uuid NOT NULL,
  payload     jsonb NOT NULL,
  recorded_at timestamptz NOT NULL
);

CREATE TABLE write.mock_exams (
  id         uuid PRIMARY KEY,
  user_id    uuid NOT NULL,
  command_id uuid NOT NULL,
  payload    jsonb NOT NULL,
  status     text NOT NULL CHECK (status IN ('processing', 'completed', 'failed')),
  version    integer NOT NULL DEFAULT 1,
  result     jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE write.outbox (
  id             bigserial PRIMARY KEY,
  event_id       uuid NOT NULL UNIQUE,
  event_type     text NOT NULL,
  aggregate_id   uuid NOT NULL,
  correlation_id uuid NOT NULL,
  envelope       jsonb NOT NULL,      -- envelope do §5 da arquitetura
  created_at     timestamptz NOT NULL DEFAULT now(),
  published_at   timestamptz,
  attempts       integer NOT NULL DEFAULT 0,
  last_error     text
);
CREATE INDEX outbox_pending ON write.outbox (id) WHERE published_at IS NULL;

CREATE TABLE write.processed_events (
  consumer     text NOT NULL,         -- ex.: 'essay-correction'
  event_id     uuid NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (consumer, event_id)
);

CREATE TABLE write.ai_usage (
  id                  bigserial PRIMARY KEY,
  essay_id            uuid NOT NULL,
  step                text NOT NULL DEFAULT 'correction' CHECK (step IN ('transcription', 'correction')),
  attempt             integer NOT NULL,
  model               text NOT NULL,
  prompt_version      text NOT NULL,
  input_tokens        integer NOT NULL,
  cached_input_tokens integer NOT NULL,
  output_tokens       integer NOT NULL,
  cost_usd            numeric(12, 6) NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE write.push_tokens (       -- migração 0002
  token      text PRIMARY KEY,         -- um aparelho avisa só a última conta que entrou nele
  user_id    uuid NOT NULL REFERENCES write.users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_tokens_user ON write.push_tokens (user_id);

CREATE TABLE write.consents (          -- migração 0005; só recebe inserções
  id          bigserial PRIMARY KEY,   -- o maior de cada finalidade é o registro vigente
  user_id     uuid NOT NULL REFERENCES write.users (id),
  command_id  uuid NOT NULL,
  purpose     text NOT NULL CHECK (purpose IN ('essay_ai')),
  version     text NOT NULL,           -- versão do texto mostrado
  granted     boolean NOT NULL,        -- false revoga
  recorded_at timestamptz NOT NULL
);
CREATE INDEX consents_user_purpose ON write.consents (user_id, purpose, id DESC);

CREATE TABLE write.feedback (
  id                 uuid PRIMARY KEY,           -- commandId do envio
  user_id            uuid NOT NULL REFERENCES write.users (id),
  reason             text NOT NULL CHECK (reason IN ('answer_key', 'text', 'image', 'subject', 'other')),
  message            text,
  question_id        uuid,                       -- nulo: relato geral
  answer_key_version integer,
  selected_option    text,
  screen             text NOT NULL,
  content_revision   bigint NOT NULL,            -- revisão do acervo no aparelho
  app_version        text NOT NULL,
  platform           text NOT NULL,
  os_version         text NOT NULL,
  created_at         timestamptz NOT NULL,       -- hora do aparelho
  received_at        timestamptz NOT NULL
);
CREATE INDEX feedback_received ON write.feedback (received_at, id);
CREATE INDEX feedback_user ON write.feedback (user_id, received_at);
```

Sobre `write.entitlements`: é a tabela que a `EntitlementPort` lê, derivada de `write.subscriptions` pela regra do §14. Nenhuma rota concede Premium com base no que o app diz.

### 5.2 Esquema `read`

```sql
CREATE TABLE read.essay_view (
  essay_id          uuid PRIMARY KEY,
  user_id           uuid NOT NULL,
  status            text NOT NULL,
  theme_id          uuid,
  transcript        text,
  result            jsonb,
  failure_code      text,
  aggregate_version integer NOT NULL,
  created_at        timestamptz NOT NULL,
  as_of             timestamptz NOT NULL
);
CREATE INDEX essay_view_user ON read.essay_view (user_id, created_at DESC);

CREATE TABLE read.performance_summary ( -- obsoleta: nunca recebeu linhas
  user_id           uuid PRIMARY KEY,
  data              jsonb NOT NULL,
  as_of             timestamptz NOT NULL
);

CREATE TABLE read.mock_exam_view (
  mock_exam_id      uuid PRIMARY KEY,
  user_id           uuid NOT NULL,
  status            text NOT NULL,
  result            jsonb,
  aggregate_version integer NOT NULL,
  created_at        timestamptz NOT NULL,
  as_of             timestamptz NOT NULL
);
CREATE INDEX mock_exam_view_user ON read.mock_exam_view (user_id, created_at DESC);
```

`performance_summary` continua no banco, sem uso: o desempenho é montado na consulta, a partir das outras projeções (§11.2). Removê-la fica para uma migração de contração.

## 6. Idempotência de comandos

A chave é `(user_id, command_id)`, e a regra é: o mesmo comando enviado duas ou mais vezes produz um único efeito e devolve sempre o mesmo `202`.

Algoritmo, dentro de **uma transação**:

1. Calcular `payload_hash` (SHA-256 do JSON canônico do `payload`, com chaves ordenadas).
2. Tentar reivindicar o comando:

```sql
INSERT INTO write.command_log (user_id, command_id, command_type, payload_hash, response)
VALUES ($1, $2, $3, $4, '{}'::jsonb)
ON CONFLICT (user_id, command_id) DO NOTHING
RETURNING command_id;
```

3. Se retornou linha, o comando é novo: seguir com as regras do domínio (§7). No fim da mesma transação, `UPDATE write.command_log SET response = $resposta WHERE ...`.
4. Se não retornou linha, o comando já existe. Se outra transação ainda o estiver processando, o `INSERT` espera ela terminar (conflito de índice único) e só então devolve “nada inserido”. Ler a linha: se o `payload_hash` for igual, devolver `response` (mesmo `202`, com o cabeçalho `Idempotent-Replayed: true`); se for diferente, responder `409` com `COMMAND_ID_CONFLICT`.
5. Qualquer erro de regra (`PREMIUM_REQUIRED`, `ESSAY_QUOTA_EXCEEDED`, validação) provoca `ROLLBACK`: a linha do `command_log` some junto, nada é gravado e o mesmo `commandId` pode ser avaliado de novo mais tarde.

Consequência importante: o reenvio de um comando **já aceito** devolve o `202` original **mesmo que, nesse meio-tempo, o usuário tenha perdido o Premium ou esgotado a cota**, porque a verificação de reenvio vem antes das regras. Isso é o que impede a cota de ser cobrada duas vezes por um reenvio.

## 7. O comando `SubmitEssay`: Premium, cota e gravação

### 7.1 Passo a passo

As validações de borda (tipos e número de páginas) ocorrem antes, na camada `api`.

**Antes da transação de gravação**, para não segurar conexão do banco enquanto o armazenamento responde:

1. Se o `commandId` já foi aceito com o mesmo payload, devolver a resposta guardada e terminar. As fotos podem já ter sido apagadas.
2. Conferir plano, consentimento, cota e limites de envio, sem reservar nada. Sem isso, quem não é Premium receberia `ESSAY_PAGES_MISSING`.
3. Conferir no armazenamento se cada página existe e respeita o tamanho. Faltando alguma: `ESSAY_PAGES_MISSING` (`409`) com `missingPages`. Armazenamento fora do ar: `SERVICE_UNAVAILABLE` (`503`).

**Numa única transação**, em que qualquer recusa desfaz tudo:

1. Reivindicar o `commandId` (§6). Se for reenvio, devolver a resposta guardada e terminar.
2. Conferir se o tema está publicado e se o vestibular dele tem rubrica: `VALIDATION_FAILED` (`400`).
3. Consultar o plano pela `EntitlementPort`: `PREMIUM_REQUIRED` (`403`).
4. Conferir o consentimento vigente para a IA (§7.6): `CONSENT_REQUIRED` (`403`).
5. Reservar a cota do mês (SQL abaixo): `ESSAY_QUOTA_EXCEEDED` (`403`) com `limit`, `used` e `resetsAt`.
6. Conferir os limites de envio (§1.6): `RATE_LIMITED` (`429`). Vem depois da reserva porque o bloqueio da linha da cota põe em fila os envios simultâneos do mesmo usuário.
7. Inserir a redação com `status = 'processing'`, `version = 1`, `quota_period`, o tema com a versão dele e `page_count`.
8. Inserir no outbox o evento `EssaySubmitted` (envelope do §5 da arquitetura, `aggregateVersion = 1`, `correlationId = causationId = commandId`).
9. Gravar a resposta no `command_log` e confirmar a transação. Responder `202`.

### 7.2 Reserva atômica da cota

```sql
INSERT INTO write.essay_quota (user_id, period, used)
VALUES ($1, $2, 1)
ON CONFLICT (user_id, period)
DO UPDATE SET used = write.essay_quota.used + 1
WHERE write.essay_quota.used < $3
RETURNING used;
```

`$3` é o limite (`ESSAY_MONTHLY_LIMIT`, hoje 5). A primeira submissão do mês cria a linha com `used = 1`. As seguintes só incrementam se `used < limite`; quando a condição falha, o `UPDATE` não afeta linha e nada é devolvido. Duas submissões simultâneas com 4 usos serializam no bloqueio da linha: a segunda reavalia a condição sobre o valor confirmado e é recusada. Isso é o que torna a regra correta com dois aparelhos ao mesmo tempo.

Devolução da cota (falha permanente ou `TOO_SHORT`), na mesma transação que grava o desfecho e marca `quota_refunded`:

```sql
UPDATE write.essay_quota
SET used = used - 1
WHERE user_id = $1 AND period = $2 AND used > 0;
```

### 7.3 Período da cota e `resetsAt`

O período é calculado no fuso `America/Sao_Paulo` (premissa do §1.6). A função pura vive em `domain/essay/quota-period.ts`. Ela calcula o início do próximo mês confirmando com o `Intl` que o instante candidato cai de fato à meia-noite do dia 1 em São Paulo, em vez de fixar um deslocamento, para tolerar uma eventual mudança de regra de horário.

```ts
const sp = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', hourCycle: 'h23',
});

function partsInSaoPaulo(date: Date) {
  const get = (t: string) => Number(sp.formatToParts(date).find((p) => p.type === t)!.value);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour') };
}

export function quotaPeriod(now: Date): string {
  const { year, month } = partsInSaoPaulo(now);
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function startOfNextPeriod(now: Date): Date {
  const { year, month } = partsInSaoPaulo(now);
  const ny = month === 12 ? year + 1 : year;
  const nm = month === 12 ? 1 : month + 1;
  for (const offsetHours of [3, 2, 4]) {
    const candidate = new Date(Date.UTC(ny, nm - 1, 1, offsetHours, 0, 0));
    const p = partsInSaoPaulo(candidate);
    if (p.day === 1 && p.hour === 0) return candidate;
  }
  throw new Error('Início do mês em America/Sao_Paulo não encontrado');
}
```

Testes obrigatórios da função: 31/10/2026 às 23h59 em Brasília ainda é `2026-10`; 01/11/2026 às 00h00 em Brasília já é `2026-11`; dezembro vira janeiro do ano seguinte; `resetsAt` de outubro é `2026-11-01T03:00:00Z`.

### 7.4 Onde está o código

`application/commands/submit-essay.handler.ts` segue os passos do §7.1. As regras de plano, consentimento, cota e limites ficam em `application/commands/essay-submission-rules.ts`, porque o pedido de envio de página usa as mesmas.

O `payload` do evento carrega só identificadores (`essayId`, `userId`); o Worker busca o resto no banco e no armazenamento. Assim as fotos e o texto do aluno não viajam pelo Redis nem pelos logs de fila.

### 7.5 Envio das páginas

`POST /v1/essay-uploads` é síncrono, como o login. O app informa `essayId`, `page` e `sizeBytes` e recebe `url`, `fields` e `expiresAt` para enviar o JPEG direto ao armazenamento. A API nunca recebe os bytes.

- A chave é montada pelo servidor com o `userId` do token: `essays/{userId}/{essayId}/{page}`. O app não a escolhe.
- A autorização vale 10 minutos e só para um JPEG com exatamente `sizeBytes` naquela chave. Pedir de novo é seguro: o envio sobrescreve o mesmo objeto.
- Aplica as regras do §7.1 sem reservar cota, e recusa página de redação já enviada.
- Limite de 30 pedidos por minuto por usuário, a calibrar.

A porta é a `EssayImagePort`, e o adaptador, `infrastructure/storage/s3.essay-image.adapter.ts`, usa a API compatível com S3. O cliente fica em `s3-client.ts`, sem bucket nem regra de foto, para servir a outros usos.

- **Envio.** POST pré-assinado. A política fixa o bucket, a chave, `Content-Type: image/jpeg` e o tamanho exato, e o próprio armazenamento recusa o que for diferente.
- **Compatibilidade.** O bucket vai no caminho do endereço (`forcePathStyle`), e o checksum só é calculado quando a operação exige. A listagem usa `ListObjects`, porque a documentação da Oracle não cita `ListObjectsV2`. A exclusão é feita uma chave por vez, porque a exclusão em lote depende de um checksum que varia entre os provedores.
- **Exclusão de todas as fotos de um aluno.** Lista e apaga até a listagem voltar vazia, e falha se uma foto apagada continuar aparecendo.
- **Erros.** Levam só o nome, o código de rede e o status, sem a chave do objeto nem a assinatura. Cada operação faz até duas tentativas, com tempo limite de 10 segundos.
- **Limite conhecido.** A conferência das páginas não distingue uma página ausente de um bucket inexistente: com o nome errado em `PHOTO_BUCKET_NAME`, o envio responde `ESSAY_PAGES_MISSING`.

**Configuração** (`bootstrap/storage.ts`). Sem `PHOTO_BUCKET_NAME`, `unconfigured.essay-image.adapter.ts` ocupa o lugar do armazenamento: o envio responde `503`, e a partida registra um aviso. Se faltar só parte das variáveis `STORAGE_*`, o processo não sobe.

**O que o bucket precisa ter:** acesso privado, versionamento desligado (com ele, apagar deixa a versão antiga) e uma regra de ciclo de vida que apague o prefixo `essays/` depois de 30 dias. A credencial precisa gravar, consultar, ler, apagar e listar objetos só nesse bucket.

### 7.6 Consentimento para a IA

Nenhuma foto sai do aparelho antes do aceite: sem ele, o pedido de envio de página e o `SubmitEssay` respondem `CONSENT_REQUIRED`.

- `RecordConsent` (`POST /v1/commands/record-consent`) acrescenta um aceite ou uma revogação a `write.consents`. O histórico nunca é alterado: os papéis da API e do Worker não têm `UPDATE` nessa tabela.
- Só se aceita a versão em vigor do texto. Revogar vale sempre.
- As versões exigidas ficam em `application/consent-versions.ts`. A atual, `provisorio-1`, é um marcador até o texto da tela ser definido. Mudar o valor invalida os aceites anteriores.
- Revogar impede novos envios e interrompe os que estão na fila (proposta, ainda sem aprovação). O Worker confere o último registro antes de cada chamada à IA. Se for uma revogação, encerra a redação como `CONSENT_REVOKED`, devolve a cota e apaga as fotos e a transcrição. O envio conta no teto de 10 sem gasto de cota (§1.6).
- A conta em exclusão e a falta de registro, que só acontece depois de apagar os dados do aluno, valem como revogação.
- Fora isso, só a revogação interrompe. Uma versão nova do texto não afeta o que foi enviado com aceite válido, e quem autoriza de novo antes da chamada segue normalmente. Uma chamada já em andamento não é cancelada, e o que já foi corrigido permanece.

## 8. Outbox transacional e relay

O outbox garante que “gravou” e “vai publicar” aconteçam juntos (D5). O relay é um processo separado (`bootstrap/relay.ts`, um contêiner próprio) que lê `write.outbox` e publica no BullMQ.

### 8.1 Roteamento por tipo de evento

O outbox guarda o evento uma vez; o relay decide a quais filas ele vai. A tabela abaixo é o contrato de roteamento (ela substitui qualquer decisão local e muda só junto do §5 e do §6 da arquitetura):

| Evento | Filas de destino |
| --- | --- |
| `QuestionAnswered`, `RoutineProgressRecorded` | `projections` |
| `EssaySubmitted` | `essay-correction`, `projections` |
| `EssayCorrected`, `EssayCorrectionFailed` | `projections`, `notifications` |
| `MockExamCompleted` | `mock-exam-processing`, `projections` |
| `MockExamRegradeRequested` | `mock-exam-processing` |
| `MockExamProcessed` | `projections`, `notifications` |
| `StudyProfileUpdated`, `StudyScheduleSaved` | `projections` |
| `SubscriptionSyncRequested` | `billing` |
| `AccountDeletionRequested` | `account-deletion` |
| `AccountDeleted` | `projections` |
| Mensagem técnica `MessageDeadLettered` | `dead-letter` |

A fila `notifications`, aprovada em 27/12/2026, **precisa entrar na tabela do §6 da arquitetura junto do merge** do código que a usa.

### 8.2 Algoritmo

```sql
-- Dentro de uma transação por lote
SELECT id, event_type, aggregate_id, correlation_id, envelope
FROM write.outbox
WHERE published_at IS NULL
ORDER BY id
LIMIT 100
FOR UPDATE SKIP LOCKED;
```

Para cada linha, o relay publica um job por fila de destino com `jobId = <type>_<aggregateId>_<correlationId>` (na `dead-letter`, `<type>_<aggregateId>_<eventId>`, para a segunda falha do mesmo agregado não ser descartada como repetida) e, ao terminar o lote, marca `published_at = now()` e confirma a transação. Se o BullMQ ou o Redis falhar, a transação reverte, `attempts` e `last_error` são atualizados numa transação separada e o lote é tentado de novo depois, com intervalo crescente.

```ts
// backend/src/workers/relay/outbox-relay.ts (esqueleto)
export async function relayOnce(deps: RelayDeps): Promise<number> {
  return deps.uow.run(async (tx) => {
    const rows = await tx.outbox.claimPending(100); // FOR UPDATE SKIP LOCKED
    for (const row of rows) {
      for (const queue of ROUTES[row.eventType]) {
        await deps.queue.publish(queue, row.eventType, row.envelope, {
          jobId: `${row.eventType}_${row.aggregateId}_${row.correlationId}`,
        });
      }
    }
    await tx.outbox.markPublished(rows.map((r) => r.id));
    return rows.length;
  });
}
```

### 8.3 Garantias e limites

- **Pelo menos uma vez.** Se o processo cair depois de publicar e antes de confirmar, o lote é republicado. O `jobId` determinístico faz o BullMQ ignorar a duplicata enquanto o job existir, e o consumidor é idempotente pelo `eventId` mesmo depois que o job for removido (§9.4).
- **`jobId` válido.** O BullMQ rejeita ids com `:` e ids só de dígitos; o formato acima usa `_` e começa por letras, então é aceito. Um job removido (por `removeOnComplete`) libera o `jobId`, e por isso o `jobId` não é a garantia de idempotência.
- **Ordem.** Só vale por agregado e é verificada por `aggregateVersion` nas projeções, não pela fila.
- **Redis fora do ar.** A API continua aceitando comandos (o outbox acumula); o relay publica quando o Redis voltar. Alerta: idade da linha pendente mais antiga.
- **Intervalo.** Consulta a cada 500 ms enquanto houver linhas; 2 s quando ocioso (valores iniciais a calibrar). `LISTEN/NOTIFY` é uma otimização futura.
- **Uma instância do relay** basta no início; o `SKIP LOCKED` permite mais de uma sem duplicar o lote.
- **Limpeza.** Linhas publicadas com mais de 7 dias são removidas por uma tarefa periódica (valor a calibrar).

### 8.4 Reconciliação depois de perda de dados no Redis

A arquitetura promete que, mesmo com perda de dados no Redis, nada se perde (§6 e §11 do documento de arquitetura). O outbox sozinho não cumpre isso: uma linha já marcada como publicada deixa de ser republicada, e o job correspondente some junto com o Redis. A garantia exige um **reconciliador**, executado a cada 5 minutos no processo do relay, que republica o que ficou preso:

```sql
UPDATE write.outbox o
SET published_at = NULL
FROM write.essays e
WHERE o.event_type = 'EssaySubmitted'
  AND o.aggregate_id = e.id
  AND e.status = 'processing'
  AND o.published_at < now() - interval '15 minutes';
```

A regra é a mesma para `MockExamCompleted` e `write.mock_exams`. O limite de 15 minutos é uma proposta inicial (maior que a soma dos atrasos do backoff do §9.2). A republicação é segura: se o job ainda existir, o `jobId` determinístico faz o BullMQ ignorá-lo; se não existir, ele volta à fila; e o consumidor é idempotente pelo `eventId`. As projeções perdidas são reconstruídas por um script administrativo que relê `write.*` e reaplica os eventos. Esses dois mecanismos são pré-requisito do marco B6 e do runbook de perda do Redis do guia de DevOps.

O reconciliador também republica `AccountDeletionRequested` enquanto `write.account_deletions` mostrar uma exclusão sem data de conclusão ou com revogação pendente.

Vale o mesmo para `SubscriptionSyncRequested` sem registro do consumidor `billing` em `processed_events`: o Worker só o grava depois de ler a assinatura, então uma compra não se perde com o provedor fora do ar por mais tempo que as tentativas da fila. No mesmo ciclo, o relay pede a releitura das assinaturas cujo aviso pode ter se perdido (§14).

A falha em um desses cuidados, ou na limpeza abaixo, vai para o log e espera o ciclo seguinte. Ela não impede a publicação do outbox nem os outros cuidados.

**Limpeza periódica.** A cada hora o relay apaga: outbox publicado há 7 dias, sessões vencidas ou revogadas há 30, `command_log` e `processed_events` com mais de 90. Os prazos esperam confirmação. Ela roda no relay porque o papel dos Workers não apaga em `write`. O prazo de `command_log` precisa cobrir o reenvio mais demorado do app: depois dele, um comando repetido seria aceito como novo.

## 9. Filas BullMQ e Workers

### 9.1 Conexões

As exigências abaixo vêm da documentação “Going to production” do BullMQ, consultada em 30/10/2026.

```ts
// backend/src/infrastructure/queue/connections.ts
import { Redis } from 'ioredis';

// Produtor (API e relay): operações devem falhar rápido se o Redis cair.
export const createProducerConnection = (url: string) =>
  new Redis(url, { enableOfflineQueue: false });

// Worker: maxRetriesPerRequest precisa ser null (exigência do BullMQ).
export const createWorkerConnection = (url: string) =>
  new Redis(url, { maxRetriesPerRequest: null });
```

### 9.2 Filas e opções padrão

Filas da arquitetura (§6): `essay-correction`, `mock-exam-processing`, `projections`, `notifications`, `billing`, `account-deletion` e `dead-letter`. Nomes em kebab-case.

```ts
const defaultJobOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 10_000, jitter: 0.5 },
  removeOnComplete: { count: 1_000 },
  removeOnFail: { count: 5_000 },
} as const;
```

No backoff exponencial do BullMQ a espera antes da nova tentativa é `2^(tentativas − 1) × delay`, ou seja, 10, 20, 40 e 80 segundos para as quatro novas tentativas. Esses valores (5 tentativas, 10 s, retenção de 1.000 e 5.000 jobs) são **propostas iniciais** que a arquitetura manda calibrar com teste de carga (§19, B7). Por padrão o BullMQ guarda jobs concluídos e falhos para sempre, e é por isso que a retenção é limitada.

### 9.3 Workers

```ts
// backend/src/bootstrap/worker.ts (esqueleto)
const worker = new Worker('essay-correction', processor, {
  connection: createWorkerConnection(env.REDIS_URL),
  concurrency: env.ESSAY_WORKER_CONCURRENCY,           // proposta inicial: 2
  limiter: { max: env.ESSAY_RATE_LIMIT_PER_MIN, duration: 60_000 },
});

async function shutdown() {
  await worker.close();      // termina o job em andamento e minimiza jobs travados
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
process.on('uncaughtException', (e) => logger.error({ err: e }, 'uncaughtException'));
process.on('unhandledRejection', (e) => logger.error({ err: e }, 'unhandledRejection'));
```

- `concurrency` e `limiter` respeitam o limite de taxa e o custo da IA. Ajuste ao limite de taxa da conta no provedor, que precisa ser confirmado (§14 da arquitetura).
- O contêiner precisa de um `stop_grace_period` maior que o maior tempo de um job (tempo limite da IA mais folga), senão o job pode ser interrompido e ficar travado.
- Jobs travados (stalled) são reentregues pelo BullMQ: por isso todo processador é idempotente.

### 9.4 Idempotência do consumidor

Todo processador começa e termina na mesma regra: o efeito e o registro do `eventId` ocorrem **na mesma transação**.

```sql
INSERT INTO write.processed_events (consumer, event_id)
VALUES ($1, $2)
ON CONFLICT DO NOTHING
RETURNING event_id;
```

Se nada for devolvido, o evento já foi processado: o processador termina com sucesso sem repetir o efeito. Essa transação é a que grava o resultado (§10). Um job reentregue por travamento, uma duplicata do relay e um reprocesso manual da `dead-letter` ficam, os três, seguros.

### 9.5 Erros transitórios, permanentes e `dead-letter`

| Tipo | Exemplos | Tratamento |
| --- | --- | --- |
| Transitório | Tempo limite, `429`, `5xx` da IA; banco ou armazenamento indisponível; saída da IA inválida nas primeiras tentativas | Lançar o erro comum; o BullMQ repete com o backoff |
| Permanente | Payload inválido; conteúdo rejeitado pela IA; página ausente no armazenamento; saída fora do esquema depois das tentativas | Executar o tratamento de falha final (abaixo) e lançar `UnrecoverableError` |
| Depende só do aluno | Folha ilegível, sem texto ou arquivo que não é JPEG; autorização da IA revogada | Gravar a falha e devolver a cota, **sem** `dead-letter`: a operação não precisa ser alertada |
| Tentativas esgotadas | A última tentativa também falhou | Mesmo tratamento de falha final |

Tratamento de falha final, numa **única transação**: marcar a entidade como `failed` com `failure_code`, devolver a cota (§7.2), inserir no outbox o evento `...Failed` e inserir no outbox a mensagem técnica `MessageDeadLettered` com o contexto do erro (job, tentativas, mensagem), que o relay roteia para a fila `dead-letter`. Só depois disso o processador lança `UnrecoverableError` para que o BullMQ encerre o job como falho sem novas tentativas. Como o tratamento é um passo explícito do código, ele não depende de recurso específico da versão do BullMQ.

Como saber se é a última tentativa: dentro do processador, `job.attemptsMade + 1 >= (job.opts.attempts ?? 1)` (`attemptsMade` conta as tentativas já falhas). Confirme a semântica na versão instalada com um teste.

Reprocesso manual: um comando administrativo interno (fora da API pública, executado por script) relê a `dead-letter`, valida e republica no outbox com `jobId` novo. O guia de DevOps tem o runbook.

### 9.6 Métricas das filas

O BullMQ 6.5.2 expõe `queue.exportPrometheusMetrics()` (verificado nas definições de tipos), que devolve texto no formato do Prometheus. Métricas mínimas exigidas pela arquitetura (§6): profundidade, idade do job mais antigo, latência de processamento, taxa de falha e crescimento de `dead-letter`. O mais importante é o alerta de crescimento da `dead-letter`.

### 9.7 Worker de avisos (`notifications`)

Consome `EssayCorrected`, `EssayCorrectionFailed` e `MockExamProcessed` e envia o aviso pelo serviço de push do Expo, atrás de `PushPort` (`application/ports/push.port.ts`). O adaptador usa o `fetch` nativo, sem biblioteca nova. Regras conferidas na documentação do Expo em 27/12/2026: até 100 mensagens por requisição e 600 avisos por segundo por projeto.

1. Se o `eventId` já foi processado, o usuário não tem aparelho registrado ou desligou os avisos no perfil (`push_enabled` falso), termina sem enviar. Quem nunca escolheu recebe: o aparelho só registra o token depois da permissão do sistema.
2. Aplica a projeção do agregado (idempotente). As filas `projections` e `notifications` não têm ordem entre si; assim, quando o aviso chega, a consulta já devolve o estado novo.
3. Envia `{ type, aggregateId, correlationId }` como dado e um texto fixo por tipo, sem nota, texto de redação ou dado pessoal. Redação usa o canal Android `essay`, criado pelo app; simulado usa o canal padrão.
4. Registra o `eventId` só depois do envio. Uma queda no meio repete o aviso, em vez de perdê-lo; `collapseId` e `tag` fazem o repetido substituir o anterior no aparelho.

| Resposta do Expo | Tratamento |
| --- | --- |
| `DeviceNotRegistered` | Remove o token de `write.push_tokens`; não falha o job |
| `MessageRateExceeded`, `408`, `429`, `5xx`, tempo limite (10 s) ou resposta fora do formato | Transitório: o BullMQ repete com o backoff do §9.2 |
| Outros `4xx` ou outra recusa por aparelho | Permanente: copia para a `dead-letter` |
| Tentativas esgotadas | Copia para a `dead-letter` |

Limites conhecidos:

- Os recibos do Expo (consulta cerca de 15 minutos depois do envio) não são lidos. Falhas que só aparecem neles, como credencial inválida do Firebase ou da Apple, não chegam às métricas. Um aparelho desinstalado só é removido quando o Expo responder `DeviceNotRegistered` num envio seguinte. Ler os recibos exige guardar os identificadores de envio, em outra migração.
- O reconciliador do §8.4 não republica avisos: se o Redis perder dados, o aviso se perde e o app descobre o resultado pela consulta periódica.

### 9.8 Worker de simulados (`mock-exam-processing`)

Consome `MockExamCompleted` e `MockExamRegradeRequested`, corrige com o gabarito vigente e publica `MockExamProcessed`. O `eventId` entra em `processed_events` na mesma transação do resultado.

- O resultado é o número de acertos, e não uma nota oficial ou estimada. Questão em branco conta como erro.
- Questão anulada vale o ponto na Fuvest e sai do total nos demais vestibulares.
- Quando a publicação de uma versão nova muda alguma resposta certa, os simulados concluídos daquela prova voltam à fila com `MockExamRegradeRequested`, porque a conclusão acontece uma vez só. O Worker só grava e avisa se o resultado mudar. `MockExamProcessed` pode, então, se repetir: um projetor de desempenho substitui o resultado, em vez de somar.
- O Worker bloqueia a linha da prova (`FOR SHARE`) para que um gabarito novo não entre no meio da correção.
- Na última tentativa, o evento é copiado uma vez para a `dead-letter`, e o simulado continua em processamento para o reconciliador do §8.4 republicar.

### 9.9 Carga do acervo por operador

Não há rota pública para isto. `--database` repete o nome do banco de `DATABASE_URL`, e o comando recusa rodar se os dois forem diferentes.

| Comando | Efeito |
| --- | --- |
| `npm run content:check -- <pasta>` | Valida `content.json` e as imagens, sem banco, e mostra o identificador |
| `npm run content:import -- <pasta> --by <nome> --database <banco>` | Grava o rascunho; repetir o mesmo conteúdo não faz nada |
| `npm run content:review -- <pasta> --by <nome> --database <banco>` | Registra a revisão, que precisa ser de outra pessoa e sobre o mesmo conteúdo |
| `npm run content:publish -- <pasta> --database <banco>` | Envia as imagens do que está liberado, publica e lista o que ficou de fora e por quê |
| `npm run content:withdraw -- <identificador> --database <banco>` | Tira das consultas e preserva as respostas |
| `npm run content:topics -- <temas.json> --database <banco>` | Acrescenta temas de estudo à lista fechada, a partir de `[{ "subject", "name" }]`. Rode antes de importar uma prova com temas |
| `npm run content:pack -- <pacote.json> --database <banco>` | Grava o acervo publicado no arquivo que entra no build do app (§9.11) |

Os nomes de quem importa e de quem revisa são informados pelo operador, e não autenticados.

**Imagens das provas.** São PNG ou JPEG de até 1 MB (1.000.000 bytes); `content:check` confere o formato pelo conteúdo do arquivo e recusa o que passar do limite. O `assetId` é o SHA-256 do arquivo, então uma imagem publicada nunca muda.

- **Publicação.** O comando recebe a pasta, que precisa ser igual ao rascunho revisado. As imagens dos itens liberados são enviadas antes de a publicação ser gravada: se um envio falhar, nada é publicado, e basta repetir o comando. A imagem de um item sem licença liberada não sai da pasta.
- **Armazenamento.** Bucket privado, separado do das fotos, com a chave `content/{assetId}` (`s3.content-image.adapter.ts`, sobre o cliente do §7.5). O que já está lá não é reenviado. A leitura confere o SHA-256 e recusa um arquivo diferente.
- **Leitura.** `GET /v1/content-assets/{assetId}` consulta primeiro `read.content_asset_view`, e por isso a retirada vale também para o que está em cache no servidor. A cópia que o app já baixou continua no aparelho.
- **Cache.** A API guarda em `CONTENT_CACHE_DIR` cada imagem lida e a busca uma vez só, mesmo com pedidos simultâneos. Um problema no disco vira aviso no log, e a leitura segue pelo armazenamento. Nada é descartado: o tamanho máximo é o do acervo publicado.
- **Configuração.** Sem `CONTENT_BUCKET_NAME`, o conteúdo sem imagem continua sendo publicado e lido, a publicação com imagem é recusada e a leitura de imagem responde `503`.
- **Credenciais.** A da API só lê. A da publicação, usada só pelo operador, consulta, lê, lista e grava. Nenhuma apaga. Sem permissão de listar, um armazenamento S3 responde `403`, e não `404`, à consulta de um objeto que não existe, e a publicação falha.

### 9.10 Worker de exclusão de conta (`account-deletion`)

Consome `AccountDeletionRequested`:

1. Revoga o acesso no provedor de login, por `AccessRevocationPort`. O código da Apple vale uma vez só: ele é trocado por um token, que é guardado antes de ser usado, e a nova tentativa usa o token. Uma falha aqui não segura os passos seguintes.
2. Apaga todas as fotos do aluno.
3. Apaga o cliente no provedor de assinaturas, se houver um configurado (§14). A assinatura na loja continua: só o aluno a cancela.
4. Numa transação, apaga as projeções e executa `write.erase_account`, conclui o registro mínimo e publica `AccountDeleted`.

Todo passo pode ser repetido. Só a primeira falha final vai para a `dead-letter`, e o reconciliador continua tentando.

- **Redação na fila.** A partir do pedido, nenhuma redação da conta é enviada à IA: o Worker de correção trata a conta em exclusão como autorização retirada (§7.6). Uma chamada já em andamento termina sem gravar nada do aluno, e o custo dela é gravado sem vínculo.
- **Projeção atrasada.** `AccountDeleted` faz o projetor apagar de novo as projeções, porque uma tarefa atrasada pode ter regravado uma linha.
- **Apple.** O app manda o código de um login refeito na confirmação. A API o troca por um token ainda no pedido, porque o código vence em poucos minutos e a fila pode atrasar. O Worker revoga o token em `/auth/revoke`. Se a Apple não responder, o código fica guardado e o Worker tenta a troca. Código ou token recusado (`invalid_grant`, `invalid_request`) não é repetido: a conta é excluída, o log registra, e resta ao aluno tirar o acesso nos ajustes da conta Apple (TN3194).
- **Sem a chave da Apple** (§18), `unconfiguredAccessRevocation` descarta o código, e só há o caminho manual.
- **Fotos.** Sem armazenamento, `unconfiguredEssayImages` não falha em `removeAllOf`, porque nenhuma foto foi enviada. Por isso, depois que o app começar a receber fotos, nunca retire `PHOTO_BUCKET_NAME` do Worker: a exclusão de conta terminaria sem apagá-las. Com o armazenamento configurado, o Worker falha e tenta de novo se sobrar alguma foto. Uma foto enviada com uma autorização emitida até 10 minutos antes do pedido pode chegar depois do apagamento: só a regra de ciclo de vida do armazenamento a remove.
- **Tabela nova com dados do aluno:** inclua-a em `write.erase_account` por uma migração que substitua a função. Se ela estiver em `read`, inclua-a em `eraseReadModels`. O teste de integração falha se uma tabela com `user_id` ficar de fora.

### 9.11 Questões no app: pacote e diferenças

O texto, as alternativas e o gabarito das questões ficam no app. O arquivo inicial entra no build, e o app baixa só o que mudou depois dele. O formato está em `contracts/content/content-pack.ts`, e os dois caminhos usam o mesmo código (`get-content-changes.handler.ts`).

- **Revisão.** O projetor de provas avança `read.content_revision` na mesma transação em que troca as questões. O bloqueio dessa linha põe as publicações em fila: quem recebeu uma revisão já recebeu tudo o que mudou até ela. O número acompanha o relógio, em segundos, e nunca repete. Assim, depois de restaurar um backup, a próxima publicação continua à frente do que os aparelhos já têm.
- **O que muda.** A prova muda a cada versão. Uma questão igual à anterior mantém a revisão dela e não é baixada de novo. A que sai vai para `read.question_removal_view`, até voltar.
- **`requiresConnection`.** Verdadeiro com imagem no enunciado ou em alguma alternativa; imagem só na explicação não conta. Na prova, basta uma questão dela.
- **Pedido.** O app repete `since` e segue `nextAfter` até o fim, e só então guarda a `revision` da última página. Repetir ou recomeçar é inofensivo. Uma `revision` que o servidor ainda não teve responde `reset: true` na primeira página, com o acervo inteiro. Um `schema` desconhecido responde `400`.
- **Pacote.** Traz só o que está publicado, portanto com licença liberada. Um banco sem provas gera um pacote vazio e válido. O arquivo tem o texto das provas e **não entra no repositório**, que é público.
- **Retirada.** Alcança os aparelhos quando eles se conectam. Uma retirada por direito de uso pede também um pacote novo e uma versão nova do app na loja.
- **Resposta atrasada.** `AnswerQuestion` aceita questão que já saiu, com qualquer versão de gabarito que exista, porque o aluno pode ter respondido sem conexão.
- **Depois de restaurar um backup**, publique de novo, com versão maior, o que tinha mudado desde ele. Até lá, o app recebe `reset: true` e fica com o acervo do backup.

## 10. Worker de correção de redação e integração com a IA

### 10.1 Pipeline

1. Consumir o job `EssaySubmitted`; obter o `eventId` e o `essayId`.
2. Ler (sem registrar nada) a redação, o tema e se o `eventId` já consta em `processed_events`. Se a redação já terminou, repetir só a exclusão das fotos e encerrar com sucesso: o Worker pode ter caído entre gravar o resultado e apagá-las.
3. Se ainda não há transcrição, ler as páginas em ordem, conferir que são JPEG e chamar `AiPort.transcribeEssay`. Guardar o texto na mesma transação que registra o custo, para uma nova tentativa ir direto à correção.
4. Contar as linhas escritas. Até 7, gravar o resultado `TOO_SHORT` sem chamar a correção e ir ao passo 8.
5. Chamar `AiPort.correctEssay` com o texto e o tema.
6. Registrar o uso de tokens em `write.ai_usage`, com o passo (também em caso de saída inválida, porque a chamada foi cobrada).
7. Validar a saída com `zod` e montar o resultado (§10.4). Inválida: erro transitório; nas tentativas finais, falha permanente (§9.5).
8. Numa transação: gravar `result`, `prompt_version`, `model`, `status = 'completed'`, `version = 2`, devolver a cota se for `TOO_SHORT`, e inserir no outbox o `EssayCorrected` (`aggregateVersion = 2`).
9. Apagar as fotos. Se a exclusão falhar, a correção vale do mesmo jeito, e a regra de ciclo de vida do armazenamento apaga o que sobrar.

Logo antes de cada chamada à IA, nos passos 3 e 5, o Worker confere se a autorização foi revogada (§7.6).

O armazenamento e a IA são chamados **fora de transação**, cada chamada de IA com tempo limite próprio e `AbortSignal`.

O registro em `processed_events` acontece **na transação do passo 8**, junto do resultado: o passo 2 só lê. Se uma chamada à IA for refeita por uma reentrega, o resultado gravado e o evento continuam únicos, mas a chamada pode ser cobrada duas vezes; por isso o `ai_usage` registra cada resposta e as saídas inválidas têm limite baixo em cada passo (proposta: 2).

### 10.2 `AiPort`

```ts
// backend/src/application/ports/ai.port.ts
export type AiUsage = {
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
};

export type AiOutput = {
  raw: unknown;       // saída bruta; só o Worker a vê e ela é validada antes de qualquer uso
  model: string;
  usage: AiUsage;
};

export interface AiPort {
  transcribeEssay(
    input: { pages: Uint8Array[]; promptVersion: string },
    opts: { signal: AbortSignal },
  ): Promise<AiOutput>;
  correctEssay(
    input: { essayText: string; theme: EssayThemeRecord; promptVersion: string },
    opts: { signal: AbortSignal },
  ): Promise<AiOutput>;
}

export class TransientAiError extends Error {}  // tempo limite, 429, 5xx: o BullMQ repete
export class PermanentAiError extends Error {}  // conteúdo rejeitado: sem novas tentativas
```

### 10.3 Adaptador da OpenAI

Fica em `infrastructure/ai/openai.ai.adapter.ts`. Regras:

- O modelo vem de `AI_MODEL`. A documentação do `gpt-6.1-terra` (27/12/2026) confirma o identificador, a entrada de texto e imagem, a saída estruturada, o contexto de 1.050.000 tokens e a saída de até 128.000. Ela não informa os limites de resolução nem os tokens por imagem desse modelo.
- As fotos vão no corpo da requisição, em base64. Nenhum endereço do armazenamento sai do servidor.
- Construa o cliente com **`maxRetries: 0`**: as tentativas são do BullMQ (backoff, limite de taxa e contagem de falhas). Retentativas escondidas no SDK dobrariam o custo e confundiriam a contagem.
- Tempo limite por chamada em `AI_TIMEOUT_MS`, mais um `AbortSignal` do Worker.
- Traduza erros: tempo limite, `429` e `5xx` viram `TransientAiError`; rejeição de conteúdo e erro `4xx` de requisição viram `PermanentAiError`.
- A chave `OPENAI_API_KEY` existe só no servidor, fora do repositório e dos logs.
- O endereço do provedor é fixo no código e sempre informado ao SDK. Sem isso, o SDK leria `OPENAI_BASE_URL` do ambiente e mandaria as redações para lá. A única troca possível é pelo servidor simulado (§17.1).
- O adaptador **não** loga o texto, as fotos nem a resposta bruta.
- Envie só as fotos, o texto da redação, o tema e os critérios: nada de `userId`, e-mail ou metadados do aluno (minimização, LGPD).

### 10.4 Prompts versionados

Cada versão é um arquivo em `infrastructure/ai/prompts`, com instruções, formato de saída estruturada e esquema `zod`. Mudar o texto, o critério ou o esquema cria outra versão. Regras comuns:

- **Prefixo estável primeiro.** Instruções e rubrica vêm no início e o texto da redação por último. Assim o prefixo pode ser servido do cache de entrada (US$ 0,05 por milhão de tokens, contra US$ 1,00 sem cache).
- **Texto do aluno é dado.** Tema e redação vão num objeto JSON, e as instruções dizem que nada ali é ordem para o modelo.
- **Versão registrada.** Cada resultado grava `prompt_version` e `model`, para auditoria e comparação.

**Transcrição (`transcricao-v1`).** Copia o manuscrito linha a linha, com os erros do aluno, e usa `[ilegível]` no lugar do que não dá para ler. A folha é recusada com `IMAGE_UNREADABLE` se a IA não conseguir lê-la ou se mais de 10% das palavras forem ilegíveis (a calibrar com folhas reais), e com `NO_ESSAY_TEXT` se não houver texto.

**Correção do Enem (`enem-v1`).** Critérios aprovados em 27/12/2026, resumidos da cartilha do participante de 2026 do Inep. A IA devolve a nota de cada competência (0, 40, 80, 120, 160 ou 200), o motivo de uma nota zero, as linhas copiadas dos textos de apoio e até 8 comentários com um trecho literal. O resto é do servidor, em `domain/essay/grading.ts`:

- o total, o ponto forte e o ponto a melhorar, que ficam nulos quando todas as notas são iguais;
- a posição de cada trecho na transcrição; comentário com trecho que não existe nela é descartado;
- a regra das 7 linhas, sem contar as copiadas. O título conta.

**Limite conhecido:** quando o tema é publicado sem os textos de apoio (`supportTextsOmitted`), a cópia deles não é detectada. A IA é avisada de que existem outros textos, mas não os vê. A regra das 7 linhas e as notas da C2 e da C3 podem sair mais altas do que deveriam.

Zero na C2 anula a redação na cartilha, então a saída que traz esse zero sem o motivo é inválida.

**Identificação fora do espaço destinado não zera a nota.** Na prova, nome, assinatura ou rubrica fora do lugar é motivo de nota zero. No app, o aluno fotografa a própria folha, sem um espaço oficial para se identificar. Por isso a transcrição deixa de fora o nome e outros dados do aluno, e a correção não vê nem penaliza a identificação. O mesmo vale para desenhos, que a transcrição não carrega.

Só o Enem tem rubrica (`domain/essay/rubric.ts`). Temas de outros vestibulares não aceitam redação.

**A `enem-v1` ainda não pode ser ativada em produção.** Antes, é preciso conferir a descrição dos níveis de cada competência com o PDF da cartilha, porque ela foi escrita a partir de um resumo, e comparar as notas com as de corretores qualificados numa amostra autorizada. Estar registrada não a ativa: sem `AI_PROMPT_VERSION`, o Worker não consome a fila.

### 10.5 Custo e freio orçamentário

Cada chamada grava em `write.ai_usage` os tokens (entrada, entrada em cache e saída) e o `cost_usd`, calculado com os preços configurados (`AI_PRICE_INPUT_PER_M=1.00`, `AI_PRICE_CACHED_INPUT_PER_M=0.05`, `AI_PRICE_OUTPUT_PER_M=5.00`). A fórmula é:

`cost_usd = (entrada_sem_cache × preço_entrada + entrada_em_cache × preço_cache + saída × preço_saída) ÷ 1.000.000`

Com esses registros, as estimativas do §1.8 (US$ 97,50 por mês a cada 1.000 assinantes Premium no cenário base) são substituídas por medições logo nas primeiras semanas. Opcionalmente, `AI_MONTHLY_BUDGET_USD` ativa um freio: antes de cada chamada o Worker compara o gasto do mês e, ao ultrapassar o valor, pausa a fila (`worker.pause()`) e dispara um alerta. As redações continuam na fila, não falham. O freio é recomendado e entra no marco B6 se aprovado.

### 10.6 O que o Worker nunca faz

Não devolve a saída bruta da IA ao app, não expõe detalhes de erro do provedor em nenhuma resposta, não mantém conexão de banco aberta durante a chamada à IA e não envia dado além do necessário ao provedor.

### 10.7 Comparação com corretores

`npm run essays:compare` corrige uma amostra autorizada pelas mesmas regras do Worker e compara as notas com as de um corretor. É o passo exigido antes de liberar uma versão do prompt (§10.4). Não usa o banco nem grava nada, e a saída só tem códigos e notas.

```bash
npm run essays:compare -- check <pasta>   # confere a amostra, sem chamar a IA
npm run essays:compare -- run <pasta>     # corrige e compara; as chamadas são cobradas
```

O comando lê `AI_PROMPT_VERSION`, `AI_MODEL`, `AI_TIMEOUT_MS`, os três preços e `OPENAI_API_KEY`. Com `AI_FAKE_URL` (§17.1), roda sem custo, e o critério sai como "sem valor". O `check` só precisa de `AI_PROMPT_VERSION`.

A pasta fica fora do repositório, e o comando recusa uma que esteja dentro de um. Ela traz as fotos ou os textos e o arquivo `amostra.json`:

```json
{
  "authorization": "Quem autorizou o uso destas redações e o envio à IA, e quando",
  "themes": { "tema-1": "../temas/tema-1" },
  "essays": [
    { "id": "r01", "theme": "tema-1", "pages": ["r01-1.jpg"], "scores": { "C1": 160, "C2": 120, "C3": 120, "C4": 140, "C5": 80 } },
    { "id": "r02", "theme": "tema-1", "text": "r02.txt", "scores": { "C1": 120, "C2": 120, "C3": 80, "C4": 120, "C5": 40 } }
  ]
}
```

- `id` é um código, nunca o nome de quem escreveu.
- `themes` aponta para pastas de tema no formato do §9.9. Como em produção, a IA só recebe os textos de apoio com licença liberada.
- `pages` mede a leitura da letra e a correção juntas; `text` mede só a correção.
- `scores` vai de 20 em 20, porque pode ser a média de dois corretores.

O resultado mostra, por competência e no total, a média do corretor, a da IA, a diferença média sem o sinal e a tendência, que é positiva quando a IA dá notas mais altas.

**Critério, ainda a aprovar:** diferença média de até 80 pontos no total, sem o sinal, para um erro para cima não compensar outro para baixo. O valor está em `MAX_MEAN_TOTAL_DIFFERENCE`. Se alguma redação ficar de fora, por folha ilegível ou falha da IA, o critério sai como inconclusivo. O comando não ativa nada: a decisão de liberar é de quem responde pelo produto.

Se a IA continuar falhando depois de duas novas tentativas, o comando para e mostra o que já foi corrigido. Uma nova execução corrige a amostra inteira de novo, com novo custo.

## 11. Projeções e lado de leitura

### 11.1 Projetores

Projetores (`application/events`) consomem a fila `projections` e atualizam `read.*`. Há duas regras de idempotência, escolhidas pelo tipo de projeção:

- **Linha por agregado** (`essay_view`, `mock_exam_view`): aplicar somente se `aggregateVersion` do evento for maior que a da linha. Um evento antigo ou repetido é ignorado.

```sql
INSERT INTO read.essay_view
  (essay_id, user_id, status, aggregate_version, created_at, as_of)
VALUES ($1, $2, $3, $4, $5, now())
ON CONFLICT (essay_id) DO UPDATE
SET status = EXCLUDED.status, result = $6, failure_code = $7,
    aggregate_version = EXCLUDED.aggregate_version, as_of = now()
WHERE read.essay_view.aggregate_version < EXCLUDED.aggregate_version;
```

- **Acumuladores** (`focus_daily`): registrar `(consumer, event_id)` em `write.processed_events` na mesma transação do incremento.

Perfil, cronograma e foco:

- `study_profile_view` e `study_schedule_view` são linhas por agregado, com `aggregateId` igual ao `userId`.
- `focus_daily` é um acumulador: registra `('focus-daily', event_id)` em `write.processed_events` na mesma transação da soma. A sessão conta no dia em que começou, em `America/Sao_Paulo`.

Questões respondidas (`question_progress`), com `QuestionAnswered` e `MockExamProcessed`:

- O estado é refeito a partir de **todas** as respostas do aluno àquela questão, do treino e dos simulados corrigidos, em ordem de horário. Nada é somado: evento repetido, atrasado ou fora de ordem chega ao mesmo resultado, sem `processed_events`. Um bloqueio por aluno (`pg_advisory_xact_lock`) impede que dois eventos façam a conta ao mesmo tempo.
- A resposta vale no horário do aparelho, porque pode ter sido dada sem conexão, e nunca depois do recebimento. Questão em branco no simulado não é resposta.
- O acerto é pelo gabarito vigente. Ao publicar uma versão da prova, o projetor atualiza área e matéria e refaz as linhas calculadas por um gabarito anterior, uma transação por aluno. A questão anulada não conta e sai da revisão.
- **Revisão** (`domain/study/question-progress.ts`): a questão errada vence em 1 dia; acertada na data ou depois, volta em 3 e em 7 dias e sai com o terceiro acerto. Acertar antes da data não muda nada, e errar recomeça. Os intervalos ficam em `REVIEW_INTERVAL_DAYS`; ao mudá-los, rode a reconstrução.
- **Reconstrução:** `npm run progress:rebuild -- --database <banco>` refaz as linhas de todos os alunos, com o sistema no ar. Rode uma vez depois de publicar a `0008`, para incluir o que já tinha sido respondido.

Dias de estudo (`study_daily`), com `QuestionAnswered`, `MockExamProcessed`, `RoutineProgressRecorded` e `EssaySubmitted`:

- O evento só aponta o fato. O projetor descobre o dia dele e refaz esse dia inteiro a partir do write store, com um bloqueio por aluno. Como em `question_progress`, evento repetido ou fora de ordem não muda o resultado, sem `processed_events`.
- O dia é o de `America/Sao_Paulo`, pelo horário do aparelho e nunca depois do recebimento: a hora da resposta, o fim do simulado, o fim da sessão de foco e o envio da redação (`submitted_at`). O que chega atrasado conta no dia em que foi feito.
- O fim da sessão de foco é o início mais o foco e as pausas, porque o comando não traz a hora do fim. Uma sessão que passa da meia-noite conta aqui no segundo dia e, em `focus_daily`, no primeiro.
- As questões do dia são as diferentes, somando treino e simulado corrigido. Questão em branco não conta, e o simulado em branco conta como simulado.
- A linha guarda quantidades, e não se o dia conta. A meta fica em `STUDY_DAY_GOAL` (`domain/study/study-streak.ts`) e é aplicada na leitura: mudá-la não exige reconstrução, mas muda também a sequência passada.
- **Reconstrução:** o mesmo `npm run progress:rebuild`. Rode depois de publicar a `0012`, para incluir o estudo anterior a ela.

O `as_of` de cada linha é o instante da aplicação; é ele que a API devolve.

### 11.2 Consultas

Handlers de consulta (`application/queries`) leem **apenas** `read.*`, não importam `domain/` e sempre devolvem `asOf`. Cada consulta filtra por `user_id` do token: um usuário nunca lê dado de outro.

- `GetEssay`: devolve `404` quando a linha não existe. Logo depois de um `202`, a projeção ainda pode não ter sido aplicada; o app sabe disso e trata o `404` transitório como “em processamento” (guia do Front-End).
- `GetEssayList`: lista as redações do usuário em `read.essay_view`, paginada por `created_at` (`limit` de 1 a 100, padrão 20). O `result` só sai por `GetEssay`.
- `GetMockExamHistory` e `GetMockExamResult`: leitura direta das projeções.
- `GetPerformanceSummary`: montado na leitura, a partir de `question_progress`, `mock_exam_view`, `essay_view` e `focus_daily`. Matéria forte e fraca só aparecem com pelo menos duas matérias de 10 questões respondidas e aproveitamento diferente; no empate, vale a mais respondida. Redação de texto insuficiente fica de fora. Os limites são constantes do handler.
- `GetQuestionProgress`: todas as questões que o aluno já respondeu, em páginas de até 500 por `question_id`. O app monta a fila de revisão com esta lista e o texto que já tem.
- `GetStudyStreak`: lê todos os dias do aluno em `read.study_daily` e calcula a sequência no pedido, porque ela depende de que dia é hoje. Hoje sem estudo ainda não quebra a sequência que terminou ontem. Não há congelamento nem recuperação de dia perdido.
- Acervo (§1.7): leitura de `read.essay_theme_view`, `read.exam_paper_view` e `read.question_view`. A consulta das questões de um simulado não devolve o gabarito.

### 11.3 Consistência e atraso

Se o projetor atrasa, a consulta devolve um `asOf` antigo e a interface sinaliza o atraso. O alerta correspondente (idade do job mais antigo da fila `projections`) está no guia de DevOps.

## 12. API HTTP

### 12.1 Rotas

| Método e rota | Tipo | Observação |
| --- | --- | --- |
| `POST /v1/auth/login`, `/v1/auth/refresh`, `/v1/auth/logout` | Autenticação | HTTP síncrono, não são comandos (§13) |
| `POST /v1/commands/answer-question` | Comando | `202` |
| `POST /v1/commands/record-routine-progress` | Comando | `202` |
| `POST /v1/essay-uploads` | Autorização de envio | `200`; síncrono, não é comando (§7.5) |
| `POST /v1/commands/submit-essay` | Comando | `202`; as recusas estão no §7.1 |
| `POST /v1/commands/record-consent` | Comando | `202`; aceite ou revogação (§7.6) |
| `POST /v1/commands/submit-feedback` | Comando | `202`; relato de problema, sem evento (§12.5) |
| `GET /v1/team/feedback` | Consulta da equipe | Lê do write store; `404` sem `TEAM_API_KEYS` (§12.5) |
| `POST /v1/commands/refresh-entitlements` | Comando | `202`; pede a leitura da assinatura, até 10 por hora por conta (§14) |
| `POST /v1/webhooks/billing` | Aviso do provedor | `200`; `404` sem `REVENUECAT_WEBHOOK_AUTHORIZATION` (§14) |
| `POST /v1/commands/complete-mock-exam` | Comando | `202` |
| `POST /v1/commands/update-study-profile` | Comando | `202`; atualização parcial, com pelo menos um campo |
| `POST /v1/commands/save-study-schedule` | Comando | `202`; substitui o cronograma inteiro |
| `POST /v1/commands/register-push-token` | Comando técnico | `202` |
| `POST /v1/commands/request-account-deletion` | Comando | `202`; o reenvio devolve o mesmo `202`, mesmo depois da exclusão |
| `GET /v1/essays/{essayId}`, `/v1/me/essays` | Consulta | Com `asOf` |
| `GET /v1/me/entitlements`, `/v1/me/performance`, `/v1/me/mock-exams`, `/v1/mock-exams/{id}` | Consulta | Com `asOf` |
| `GET /v1/me/question-progress` | Consulta | Com `asOf`; só identificadores |
| `GET /v1/me/consents` | Consulta | Lê do write store (§14) |
| `GET /v1/essay-themes`, `/v1/essay-themes/{themeId}` | Consulta | Com `asOf` |
| `GET /v1/exam-papers`, `/v1/exam-papers/{paperId}/questions` | Consulta | Sem gabarito |
| `GET /v1/content-assets/{assetId}` | Consulta | Devolve o arquivo, e não JSON; `503` com o armazenamento fora do ar |
| `GET /v1/questions`, `/v1/topics` | Consulta | Com `asOf` |
| `GET /v1/content/changes` | Consulta | Traz o gabarito; de 1 a 200 itens por página |
| `GET /v1/me/study-profile` | Consulta | `200` com campos nulos quando não há perfil |
| `GET /v1/me/study-schedule` | Consulta | `200` com listas vazias quando não há cronograma |
| `GET /v1/me/focus-summary` | Consulta | Totais de hoje, por método e no geral |
| `GET /v1/me/study-streak` | Consulta | `200` com tudo zerado quando não há estudo |
| `GET /healthz` | Operação | Liveness: o processo responde |
| `GET /readyz` | Operação | Readiness: Postgres e Redis respondem |
| `GET /metrics` | Operação | Porta interna; **nunca** exposta pelo proxy |

As rotas de comando e as de consulta ficam em arquivos separados (`api/routes/commands` e `api/routes/queries`), como pede a arquitetura. As rotas chamam o handler diretamente; não há barramento genérico.

### 12.2 Validação na borda

Todo corpo, parâmetro e cabeçalho é validado com `zod` antes do handler. O esquema do backend precisa ser **compatível com o tipo de `contracts/`** em tempo de compilação, com `satisfies`, o que evita divergência sem exigir `zod` em `contracts/` (P6):

```ts
import { z } from 'zod';
import type { SubmitEssayPayload } from '@contracts/commands/submit-essay.command.ts';

const submitEssayPayloadSchema = (maxPages: number) =>
  z.object({
    essayId: z.uuid(),
    themeId: z.uuid(),
    pageCount: z.number().int().min(1).max(maxPages),
  }) satisfies z.ZodType<SubmitEssayPayload>;
```

O limite `maxPages` vem da configuração (`ESSAY_MAX_PAGES`). O `commandId` precisa ser UUID v4 e o `issuedAt` uma data ISO 8601; um relógio do aparelho absurdo (por exemplo anos no futuro) é rejeitado com `VALIDATION_FAILED`, e a decisão de tolerância é do produto.

Duas entradas bem formadas não cabem no banco e também recebem `400`, em vez de erro interno: texto com o caractere nulo, conferido em `parseInput` para todas as rotas, e data fora dos anos 1 a 9999 em UTC. Datas e cursores de página usam `instantSchema` e `cursorSchema` (`src/api/schemas.ts`).

### 12.3 Erros

Um único tratador de erros traduz erros de domínio para o `ApiError` do §1.7 (mesmo corpo, `correlationId` presente). Erro inesperado devolve `INTERNAL_ERROR` com mensagem genérica e vai para os logs e para o Sentry com o `correlationId`, nunca com o corpo da requisição.

| Erro de domínio | Resposta |
| --- | --- |
| `PremiumRequired` | `403` `PREMIUM_REQUIRED` |
| `EssayQuotaExceeded` | `403` `ESSAY_QUOTA_EXCEEDED` com `limit`, `used`, `resetsAt` |
| `ConsentRequired` | `403` `CONSENT_REQUIRED` |
| `EssayPagesMissing` | `409` `ESSAY_PAGES_MISSING` com `missingPages` |
| `EssaySubmissionLimitReached` | `429` `RATE_LIMITED` com `dailyLimit` ou com `failedLimit` e `resetsAt` |
| `FeedbackLimitReached` | `429` `RATE_LIMITED` com `dailyLimit` |
| `RefreshLimitReached` | `429` `RATE_LIMITED`, em `refresh-entitlements` |
| `EssayImagesUnavailable` | `503` `SERVICE_UNAVAILABLE` |
| `CommandIdConflict` | `409` `COMMAND_ID_CONFLICT` |
| `AccountNotFound` | `404` `ACCOUNT_NOT_FOUND`, no login com `createIfMissing: false` de uma identidade sem conta |
| `AccountDeleting` | `409` `ACCOUNT_DELETING`, no login ou na renovação de uma conta em exclusão |
| Falha de validação | `400` `VALIDATION_FAILED` |
| Token ausente ou inválido | `401` `UNAUTHENTICATED` |
| Excesso de requisições | `429` `RATE_LIMITED` com `Retry-After` |

### 12.4 Segurança HTTP

- `@fastify/helmet` com os cabeçalhos padrão. CORS **desligado**: o app nativo não precisa dele.
- **Exceção para a página web de exclusão de conta** (`src/api/web-access.ts`): com `ACCOUNT_DELETION_WEB_ORIGIN`, o navegador alcança `POST /v1/auth/login` e `POST /v1/commands/request-account-deletion`, só a partir dessa origem. As outras rotas continuam fechadas, e não há cookies. Sem a variável, nada muda.
- `@fastify/rate-limit` global e mais restrito em `/v1/auth/*`. Chave de limite: `userId` quando autenticado, IP caso contrário.
- `trustProxy` ligado, porque a API fica atrás do Caddy; o IP real vem de `X-Forwarded-For` somente do proxy.
- `bodyLimit` de 64 KiB (as fotos não passam pela API) e tempo limite de requisição.
- O servidor escuta em `0.0.0.0` apenas dentro da rede do Compose; a única porta pública é a do proxy (guia de DevOps).

### 12.5 Relatos de problemas e consulta da equipe

`SubmitFeedback` guarda o relato em `write.feedback` e não publica evento. O `id` do relato é o `commandId`. Regras, todas em constantes:

- Motivo `other` exige texto; um relato sem questão só pode ser `other`. O texto vai até 500 caracteres, sem os espaços das pontas, e vazio vira nulo.
- Até 20 relatos por aluno em 24 horas; o seguinte recebe `429`. Dois envios no mesmo instante podem passar um pouco do limite.
- A questão **não** é conferida no acervo: um relato que esperou a conexão continua valendo se ela tiver saído. Por isso a tabela não tem chave estrangeira para ela.
- O relay apaga os relatos recebidos há mais de 12 meses, e a exclusão de conta apaga os do aluno.

**Consulta da equipe.** `GET /v1/team/feedback` fica fora do grupo de rotas do aluno: o token do app não vale nela, e a chave da equipe não vale nas outras. A credencial vai em `Authorization: Bearer`. O servidor só conhece o SHA-256 de cada chave, em `TEAM_API_KEYS`, no formato `nome:hash,nome:hash`; um valor malformado impede a API de subir.

- Sem a variável, a rota não existe (`404`). Chave ausente ou errada: `401`. Limite de 30 requisições por minuto.
- Cada consulta registra no log o nome da chave e os filtros, nunca a chave.
- `location` diz onde achar a questão. Ela vem do acervo de escrita, que ainda conhece a questão depois da retirada.

Para criar uma chave e o hash dela, na máquina de quem vai usá-la:

```bash
key=$(openssl rand -base64 32); echo "chave: $key"
printf %s "$key" | sha256sum | cut -d' ' -f1
```

**Trocar uma chave:** acrescente o hash novo à variável, com o mesmo nome se quiser, reinicie a API, passe a usar a chave nova e retire o hash antigo, reiniciando de novo. Se uma chave vazar, retire o hash na hora.

No servidor, o mesmo resultado sai de `npm run --silent feedback:list -- --database <banco>`, com os filtros `--since`, `--until`, `--reason`, `--questionId`, `--after` e `--limit`.

O texto livre pode conter qualquer coisa. Ele nunca vai para os logs, mas aparece na saída da rota e do comando: não a guarde em lugar público.

## 13. Autenticação e identidade

Proposta P1: login com Google e com Apple (OIDC) sem senha. Ela não exige envio de e-mail, não guarda senha e não custa nada. Se o produto preferir outro método, só `/v1/auth/*` e o §13 mudam.

### 13.1 `POST /v1/auth/login`

Recebe `{ provider, idToken, createIfMissing? }`. A API:

1. Valida o `idToken` com `jose` contra as chaves públicas do provedor (`createRemoteJWKSet`), conferindo assinatura, `iss`, `aud` (os identificadores de cliente do app, `GOOGLE_CLIENT_IDS` e `APPLE_CLIENT_ID`, e o da página web de exclusão na Apple, `APPLE_WEB_CLIENT_ID`), `exp` e, quando usado, o `nonce`. Os endereços de chaves e os valores de `iss` dos provedores devem ser reconfirmados nas documentações do Google e da Apple na implementação.
2. Encontra ou cria `write.users` por `(provider, provider_sub)`. Com `createIfMissing: false`, só encontra: sem conta, responde `404` `ACCOUNT_NOT_FOUND` e não grava nada. A página web de exclusão usa assim, para não criar uma conta só para apagá-la.
3. Emite um JWT de acesso e um refresh token opaco aleatório.
4. Responde `{ accessToken, accessTokenExpiresAt, refreshToken }`.

### 13.2 Tokens

- **Acesso:** JWT HS256 assinado com `JWT_SECRET` (pelo menos 32 bytes aleatórios), com `sub = userId`, `iss`, `aud`, `iat` e `exp`. Validade curta (proposta inicial: 15 minutos). Só a API o verifica, então a chave simétrica basta.
- **Refresh:** 32 bytes aleatórios codificados. O banco guarda apenas o SHA-256 (`token_hash`), nunca o token. Validade inicial proposta de 30 dias.
- **Rotação:** cada renovação (`/v1/auth/refresh`) revoga o token usado e emite outro da mesma `family_id`. **Se um token já revogado for apresentado, toda a família é revogada** (indício de roubo) e o usuário precisa entrar de novo.
- **Logout:** revoga a família do token apresentado e, se vier `pushToken`, remove aquele aparelho da conta. O valor não é validado: um token desconhecido não remove nada e não impede a saída.
- Em todas as rotas autenticadas, um hook valida o JWT e coloca `userId` no contexto; o handler nunca confia em `userId` vindo do corpo.

### 13.3 Dados pessoais

O backend guarda apenas `provider`, `provider_sub` e, nas demais tabelas, `user_id`. Não guarda e-mail nem nome.

**Exclusão de conta.** `RequestAccountDeletion` põe a conta em exclusão, encerra as sessões e tira os aparelhos da lista de avisos, na mesma transação. A partir daí `acceptCommand` e a autorização de envio de fotos recusam a conta com `401`. Cada comando lê a conta com `FOR SHARE`, e assim o pedido espera os comandos em andamento. As consultas ainda respondem até o token de acesso vencer (15 minutos).

Restam os custos de IA, sem vínculo, e `write.account_deletions`: SHA-256 de `users.id`, data do pedido e da conclusão. O outbox guarda os dois eventos da exclusão por até 7 dias, só com o identificador. Os jobs concluídos no Redis também só têm identificadores.

**Depois de restaurar um backup:** o backup não tem as exclusões posteriores a ele. Antes de abrir a API, rode `npm run accounts:reapply-deletions -- <arquivo> --database <banco>` com o arquivo gerado por `npm run --silent accounts:export-deletions -- --database <banco>`. As contas voltam a ficar em exclusão, e o Worker refaz o apagamento. O log do Worker também registra o código de cada conta excluída, como segunda fonte.

## 14. Plano Premium: `EntitlementPort`

```ts
// backend/src/application/ports/entitlement.port.ts
export type Plan = 'FREE' | 'PREMIUM';

export interface EntitlementPort {
  /** Plano vigente do usuário no instante `at`; PREMIUM só se estiver dentro da validade. */
  get(userId: string, at: Date): Promise<Plan>;
}
```

O adaptador lê `write.entitlements` (`plan = 'PREMIUM'` e `valid_until` nulo ou posterior a `at`); sem linha, é `FREE`. A tabela é preenchida pela sincronização da assinatura, descrita abaixo.

**Da loja para o plano** (`src/domain/billing/subscription.ts`):

| Situação na loja | Plano |
| --- | --- |
| Ativa, inclusive com a renovação desligada | `PREMIUM` até o fim do período |
| Falha de cobrança, em carência | `PREMIUM` até o fim da carência, em leituras que valem 24 horas |
| Falha de cobrança, depois da carência (retenção) | `FREE`, com `subscription.billingIssue` |
| Pendente, pausada, expirada ou reembolsada | `FREE` |

O Premium que vem da loja sempre tem validade: sem notícia dela, ele vence sozinho.

**Sincronização** (`src/application/billing/sync-subscription.handler.ts`). Lê o estado atual pela `SubscriptionProviderPort` e grava, na mesma transação, `write.subscriptions` e `write.entitlements`:

- A leitura só vale se for mais nova que a registrada, então avisos repetidos ou fora de ordem não importam.
- Uma compra pertence a uma conta. Restaurá-la em outra é recusado enquanto a original existir; depois da exclusão da original, a compra fica livre.
- Compra feita no ambiente de teste da loja só vale para as contas aceitas pela configuração.
- Se o provedor não conhece mais a assinatura, ela vira expirada. Quem nunca assinou fica como está.
- Se o provedor falhar, nada muda.

**Provedor: RevenueCat**, pela API v2 e por HTTP, sem SDK (`infrastructure/billing/revenuecat.subscription-provider.adapter.ts`). O cliente lá é a conta do app, pelo `userId`. Só valem as assinaturas da App Store e do Google Play que liberam o direito `premium`.

- `gives_access` decide o acesso, e `status` só diz o motivo. A API não tem situação de reembolso: a compra reembolsada chega sem acesso e vira `expired`.
- A API não informa quando a carência termina. Cada leitura em carência vale por 24 horas, e a conciliação a renova.
- `purchase_id` guarda o identificador da assinatura no RevenueCat. O da loja, nessa API, é o da última cobrança e muda a cada renovação.
- Consultar uma conta que o RevenueCat não conhece não a cria. Por isso a v2, e não a v1: uma leitura atrasada recriaria o cliente apagado na exclusão da conta.
- Só um `404` do tipo `resource_missing` conta como falta de assinatura. Qualquer outra resposta é falha, com nova tentativa.

**Quem pede a leitura.** Três origens publicam `SubscriptionSyncRequested`, e o Worker da fila `billing` faz a sincronização acima:

| Origem | Quando | Regra |
| --- | --- | --- |
| `POST /v1/webhooks/billing` | O RevenueCat avisa uma mudança | Confere o cabeçalho `Authorization` inteiro. Grava o aviso em `processed_events` e o pedido na mesma transação. Do conteúdo, lê só o identificador do aviso e as contas; numa transferência, relê as duas |
| `RefreshEntitlements` | O app comprou ou restaurou | Até 10 por hora por conta, contados no `command_log` |
| Conciliação, no relay | A cada 5 minutos, para avisos perdidos | Ativa que vence em até 1 hora ou já passou do fim: releitura a cada hora. Em carência, retenção, pendência ou pausa: a cada 6 horas |

O RevenueCat reenvia um aviso por cerca de 80 minutos e desiste. A conciliação só alcança assinaturas já registradas: se o primeiro aviso de uma compra se perder, quem a recupera é o pedido do app.

**Compra de teste.** Em desenvolvimento e teste, a compra no ambiente de teste das lojas vale para todos. Em produção, só para as contas de `SUBSCRIPTION_TEST_ACCOUNTS`, como a que a revisão da Apple usa. A loja de teste do próprio RevenueCat não é aceita.

**Para ligar:** no painel do RevenueCat, crie o direito `premium` com os produtos das lojas, escolha manter a compra na conta original ao restaurar, crie uma chave v2 com `customer_information:subscriptions:read` e `customer_information:customers:read_write`, e cadastre o aviso para `https://<API>/v1/webhooks/billing` com um valor aleatório no cabeçalho `Authorization`. Depois defina as variáveis do §18. Para trocar o segredo do aviso, mude nos dois lados em seguida: os recusados no intervalo são reenviados.

**Premium de teste.** Para testar a redação sem uma compra, um operador com acesso ao banco usa o comando abaixo (`src/bootstrap/test-premium.ts`). A validade é obrigatória, e o comando recusa rodar se `NODE_ENV` não for `development` ou `test`, inclusive quando a variável está ausente.

O comando também recusa um banco de destino que não seja local (`localhost`, `127.0.0.1` ou `::1`). Em produção o Postgres atende pelo host `postgres`, na rede interna. Dois limites:

- Um túnel SSH que exponha o banco de produção em `localhost` passaria pela verificação. Nunca use o comando com um túnel aberto para produção.
- Um banco de desenvolvimento remoto não funciona com o comando.

```bash
NODE_ENV=development DATABASE_URL=... npm run premium:test -- grant <userId> 2027-01-31T00:00:00Z
NODE_ENV=development DATABASE_URL=... npm run premium:test -- revoke <userId>
```

**Exceção proposta: `GetEntitlements` lê do write store.** A consulta mostra o plano e quantas correções restam. Esse dado é pequeno, indexado por usuário e precisa ser exato (o app não pode dizer “restam 2” quando restou 1). Passá-lo por uma projeção exigiria novos eventos (`PlanChanged`, `UserRegistered`) fora do catálogo. A proposta é um handler de consulta que lê `write.entitlements` e `write.essay_quota` **pela `EntitlementPort`** (a mesma porta do comando), documentado como exceção à regra “consultas só leem o read store”. Isso precisa de aprovação e está no §14 do documento de arquitetura; a alternativa é criar os eventos e a projeção.

Resposta (`GetEntitlements`): `plan`, `essayQuota` (`limit`, `used` do período atual, `resetsAt`) ou `null` quando o plano não dá direito, e `asOf` igual ao instante da leitura.

**`GetConsents` também lê do write store**, pela `ConsentReader`, pelo mesmo motivo: o app decide com ela se mostra a tela de consentimento logo depois de um aceite ou de uma revogação. **`GetTeamFeedback`** também, porque nenhum evento leva os relatos ao read store.

## 15. Observabilidade

### 15.1 Logs

`pino` em JSON no `stdout` (o Docker coleta). Todo log e todo job carrega `correlationId` (o `commandId`). Campos comuns: `level`, `time`, `msg`, `correlationId`, `route` ou `queue`, `jobId`, `eventId`. O `redact` do `pino` remove `req.headers.authorization`, `*.text`, `*.idToken`, `*.refreshToken`, `*.accessToken`, `*.token`, `*.pushToken`, `*.transcript` e `*.fields` (a assinatura do envio). As mensagens de erro do Drizzle trazem os parâmetros da consulta; por isso, os erros que saem do `UnitOfWork` levam só o motivo e o código do Postgres e o SQL sem valores. **Texto de redação, tokens e chaves nunca aparecem em log.**

### 15.2 Métricas

Servidas por `prom-client` em `GET /metrics`, na porta interna `METRICS_PORT` (padrão `9464`, o mesmo valor do guia de DevOps), em cada processo. Todas as séries levam o rótulo `service` (`api`, `worker` ou `relay`), além das métricas padrão do Node (`process_*`, `nodejs_*`). Os nomes e rótulos abaixo são o contrato com os alertas do DevOps.

| Métrica | Tipo | Rótulos e valores | Processo | Uso |
| --- | --- | --- | --- | --- |
| `http_request_duration_seconds` | Histograma | `method`; `route` (molde da rota, por exemplo `/v1/commands/submit-essay` ou `/v1/essays/:essayId`); `status` (código HTTP, por exemplo `202`) | api | Latência e erros da API |
| `essay_quota_rejections_total` | Contador | `reason`: `premium_required`, `quota_exceeded` | api | Rejeições por Premium e por cota |
| `outbox_pending` | Gauge | — | relay | Linhas do outbox não publicadas |
| `outbox_oldest_pending_age_seconds` | Gauge | — | relay | Relay parado ou Redis fora |
| `dead_letter_total` | Contador | — | relay | Mensagens publicadas na `dead-letter` (alerta principal) |
| `push_notifications_total` | Contador | `outcome`: `sent`, `invalid_token`, `retry`, `rejected` (por aparelho), `failed` (requisição inteira: tempo limite, `4xx`, `5xx`) | worker | Avisos por push |
| `queue_jobs` | Gauge | `queue` (`essay-correction`, `mock-exam-processing`, `projections`, `notifications`, `billing`, `account-deletion`, `dead-letter`); `state` (`waiting`, `active`, `delayed`, `failed`) | worker | Profundidade das filas |
| `queue_oldest_waiting_age_seconds` | Gauge | `queue` | worker | Atraso das filas (idade do job mais antigo à espera) |
| `ai_requests_total` | Contador | `outcome`: `success`, `rejected` (conteúdo ou requisição recusados), `failed` (tempo limite, `429`, `5xx`, configuração) | worker | Uso e falhas da IA |
| `ai_tokens_total` | Contador | `kind`: `input`, `cached_input`, `output` | worker | Tokens consumidos |
| `ai_cost_usd_total` | Contador | — | worker | Custo acumulado desde o início do processo |
| `ai_cost_month_to_date_usd` | Gauge | — | worker | Custo do mês em UTC, lido de `ai_usage` (sobrevive a reinícios) |
| `ai_monthly_budget_usd` | Gauge | — | worker | Valor de `AI_MONTHLY_BUDGET_USD`; só existe quando a variável está definida |

O alerta de 80% do orçamento é `ai_cost_month_to_date_usd / ai_monthly_budget_usd > 0.8`. O mês do orçamento é o mês em UTC, como a cobrança do provedor, e não a janela da cota do aluno. A métrica só expõe o valor: o freio que pausa a fila (§10.5) continua dependendo de aprovação.

`queue_*` é lida do Redis a cada coleta, em vez de usar o `exportPrometheusMetrics` do BullMQ, porque ele repete `HELP` e `TYPE` a cada fila e invalida o texto quando várias filas são expostas juntas.


### 15.3 Erros

`@sentry/node` (plano gratuito, 5 mil erros por mês) com `sendDefaultPii: false` e filtro que remove o corpo das requisições. Alertas e painéis estão no guia de DevOps.

## 16. Segurança e LGPD

- **Segredos fora do repositório** (público): `OPENAI_API_KEY`, `JWT_SECRET`, senhas de banco e Redis vêm de variáveis de ambiente entregues pelo servidor; `.env` entra no `.gitignore` antes do primeiro uso.
- **Papéis de banco com menor privilégio:** um papel para a API e o relay (gravação em `write`, leitura de `read`), outro para Workers (gravação em `write` e `read`, sem apagar em `write`, exceto token inválido em `write.push_tokens`; a exclusão de conta usa `write.erase_account`, uma função `SECURITY DEFINER` que só esse papel executa e que recusa uma conta que não esteja em exclusão) e outro só para migrações. O papel de consultas lê somente `read` (e `write.entitlements` e `write.essay_quota`, pela exceção do §14).
- **Validação na borda** de comando, consulta, evento e saída da IA.
- **Autorização por objeto:** toda consulta e todo comando filtram por `userId` do token; trocar `essayId` na rota não pode expor a redação de outro usuário (teste obrigatório).
- **Dados em trânsito:** TLS pelo Caddy; Postgres e Redis só na rede interna, com senha. Redis com `requirepass`.
- **Minimização:** as fotos e o texto do aluno só trafegam do servidor para o provedor de IA, sem identificadores da conta; o Redis e os logs nunca os recebem. As fotos são apagadas quando a redação termina. Se o aluno escrever o nome na folha, a foto o leva ao provedor: a tela de envio deve orientar a não escrever.
- **Consentimento:** exigido antes da primeira foto (§7.6), com o texto da tela ainda por definir.
- **LGPD em aberto** (§14 da arquitetura): base legal e retenção. Nenhum comando ou consulta que dependa deles é implementado sem a decisão. A exclusão de conta foi aprovada em 27/12/2026 (§13.3).
- **Dependências:** `npm audit` e atualizações regulares; novas dependências só com aprovação.
- **Reprocesso de `dead-letter`:** feito por script administrativo, nunca por rota pública.

## 17. Testes

Executor proposto: Vitest (P7). Os testes de integração leem `TEST_DATABASE_URL`, `TEST_REDIS_URL` e `TEST_STORAGE_*` do ambiente, e os que dependem de uma variável ausente são pulados; localmente vêm do Docker Compose de desenvolvimento e, na integração contínua, de contêineres de serviço (guia de DevOps).

| Alvo | O que verificar |
| --- | --- |
| `quota-period` | Os quatro casos do §7.3, incluindo a virada em Brasília |
| Idempotência | Reenvio devolve o mesmo `202`; payload diferente com o mesmo `commandId` dá `409`; reenvio concorrente cria um único efeito |
| `SubmitEssay` | Sem Premium (`403`); com 0, 4 e 5 usos; duas submissões simultâneas com 4 usos (uma passa); reenvio não consome a cota de novo; perda do Premium depois da aceitação não invalida o reenvio; páginas que faltam; tema retirado ou sem rubrica; consentimento ausente, antigo ou revogado; limites de envio, com envios simultâneos |
| Devolução da cota | Falha permanente devolve 1 e o contador nunca fica negativo |
| Outbox e relay | Linha gravada com a transação; relay publica uma vez por fila de destino; queda após publicar gera duplicata absorvida; reconciliador republica uma redação `processing` cujo job sumiu do Redis |
| BullMQ (integração) | `jobId` duplicado ignorado; retry com backoff; `UnrecoverableError` encerra sem repetir; `dead-letter` recebe a mensagem; processador idempotente por `eventId` |
| Worker de correção | Com um `AiPort` falso e determinístico (um dublê de teste, não dado de produto): sucesso, erro transitório seguido de sucesso, saída inválida em cada passo, falha permanente, foto que não serve, autorização revogada antes de cada chamada, texto de até 7 linhas, reentrega que só apaga as fotos |
| Nota do Enem | Escala, competências exatas, motivo de zero, soma do servidor, trecho inexistente descartado |
| Projeções | Evento antigo ignorado; evento repetido não duplica contador; `asOf` atualizado |
| API | Cada status e `code` do §1.7; `404` de `GetEssay`; um usuário não lê a redação de outro; tokens inválidos e expirados; limite de taxa |
| Autenticação | `idToken` com `aud`, `iss` ou `exp` errado é recusado; rotação de refresh; reuso de token revogado revoga a família |
| Contrato | O esquema `zod` de cada comando é atribuível ao tipo de `contracts/` (falha de `tsc` se divergir) |
| Assinatura | Adaptador contra um servidor local no formato do RevenueCat; aviso sem credencial, repetido e de transferência; provedor fora do ar; aviso perdido; compra de teste; exclusão da conta |
| Ponta a ponta do §8.1 | Premium envia redação, `202`, relay, Worker (IA falsa), projeção e `GetEssay` com `completed` |

Toda nova fronteira (comando, consulta, evento, saída da IA) é testada em sucesso, entrada inválida, ausência e falha. O teste de carga (B7) é descrito no guia de DevOps; o backend fornece os cenários: rajada de comandos (latência do `202`), drenagem de fila com IA falsa de latência fixa e concorrência de cota. As metas iniciais (por exemplo, `p95` do `202` abaixo de 300 ms) são propostas a confirmar com a equipe.

### 17.1 IA simulada

`backend/test/fake-ai/` tem um servidor local que imita a parte da API Responses usada pelo adaptador. Com ele, o fluxo inteiro roda sem chave e sem custo. As transcrições e as notas são inventadas, e os textos dizem que são simulados.

```bash
npm run ai:fake   # http://127.0.0.1:4010/v1; a porta muda com FAKE_AI_PORT
```

O Worker usa o servidor com estas variáveis:

```bash
NODE_ENV=development
AI_FAKE_URL=http://127.0.0.1:4010/v1
AI_PROMPT_VERSION=enem-v1
AI_MODEL=ia-simulada
```

`AI_TIMEOUT_MS` e os três preços continuam obrigatórios. O consumo informado é zero, então o custo registrado também é.

**Trava contra o uso em produção.** Com `AI_FAKE_URL`, o Worker só sobe se todas estas condições valerem. Em produção, nenhuma das três primeiras vale:

- `NODE_ENV` é `development` ou `test`. A imagem de produção define `production`.
- `OPENAI_API_KEY` não está no ambiente. O arquivo do Worker em produção a traz.
- O banco é local (`localhost`, `127.0.0.1` ou `::1`), para uma nota inventada não chegar a um aluno.
- O servidor simulado também é local.

O servidor fica fora de `src/`, então não entra na imagem, e só escuta em `127.0.0.1`. Um túnel que exponha o banco de produção em `localhost` passa pela verificação do banco: não rode o Worker com um túnel desses aberto.

**Cenários.** Sem configuração, toda chamada dá certo. `PUT /scenario` troca o comportamento e zera a contagem; `GET /scenario` mostra o cenário e quantas chamadas chegaram em cada passo.

```bash
curl -X PUT http://127.0.0.1:4010/scenario -d '{"transcription":{"outcome":"server-error","times":2}}'
```

| `outcome` | Passo | O que o aluno recebe |
| --- | --- | --- |
| `ok` | Os dois | Dez linhas por página; nota 640 |
| `unreadable`, `illegible` | Transcrição | `IMAGE_UNREADABLE` |
| `empty` | Transcrição | `NO_ESSAY_TEXT` |
| `short` | Transcrição | Nota zero, `TOO_SHORT` |
| `zero` | Correção | Nota zero, `OFF_TOPIC` |
| `refusal`, `invalid` | Os dois | `AI_INVALID_OUTPUT`, depois de duas respostas |
| `bad-request` | Os dois | `AI_REJECTED` |
| `bad-key`, `rate-limit`, `server-error` | Os dois | Nova tentativa; `PROCESSING_FAILED` se todas falharem |

`delayMs` atrasa a resposta: acima de `AI_TIMEOUT_MS`, o Worker desiste e tenta de novo. `times` limita o cenário às primeiras chamadas, e depois o servidor volta ao normal. O cenário vale para o servidor inteiro, então não misture testes simultâneos.

## 18. Variáveis de ambiente

Somente nomes: valores nunca entram no repositório, nos logs nem nesta documentação.

| Variável | Uso | Observação |
| --- | --- | --- |
| `NODE_ENV`, `PORT`, `LOG_LEVEL` | Execução | `PORT` da API |
| `DATABASE_URL` | PostgreSQL | Um papel por processo |
| `REDIS_URL` | BullMQ | Com senha |
| `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE` | Tokens de acesso | Segredo com pelo menos 32 bytes |
| `GOOGLE_CLIENT_IDS`, `APPLE_CLIENT_ID` | Validação do `idToken` | Valores públicos |
| `ACCOUNT_DELETION_WEB_ORIGIN` | Origem da página web de exclusão de conta (§12.4), só na API | Opcional; `https://` sem barra no fim. Sem ela, nenhum navegador alcança a API |
| `APPLE_WEB_CLIENT_ID` | Services ID do login da Apple nessa página, só na API | Opcional; valor público. O do Google entra em `GOOGLE_CLIENT_IDS` |
| `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | Revogação do acesso na exclusão de conta (§9.10), **na API e no Worker** | Opcionais, sempre as três. A chave é **segredo**: o arquivo `.p8` do Sign in with Apple em base64, numa linha (`base64 -w0 AuthKey_XXXX.p8`; no Mac, `base64 -i AuthKey_XXXX.p8`). Com elas, o Worker também precisa de `APPLE_CLIENT_ID` |
| `TEAM_API_KEYS` | Consulta da equipe (§12.5), só na API | Pares `nome:sha256-da-chave` separados por vírgula. Sem ela, a rota não existe |
| `REVENUECAT_WEBHOOK_AUTHORIZATION` | Avisos do RevenueCat (§14), só na API | **Segredo**, opcional; o valor exato do cabeçalho `Authorization` cadastrado no painel deles. Sem ela, a rota não existe |
| `REVENUECAT_SECRET_API_KEY`, `REVENUECAT_PROJECT_ID` | Consulta e exclusão do assinante (§14), só no Worker | Opcionais, sempre as duas. A chave é **segredo** e da API v2. Sem elas, a fila `billing` não é consumida |
| `SUBSCRIPTION_TEST_ACCOUNTS` | Contas cuja compra de teste libera o Premium em produção (§14), só no Worker | Opcional; `userId` separados por vírgula |
| `OPENAI_API_KEY` | IA | **Segredo**; só no servidor e apenas no ambiente do Worker |
| `AI_FAKE_URL` | IA simulada (§17.1) | Só em desenvolvimento e testes; o Worker não sobe com ela em produção. `FAKE_AI_PORT` muda a porta do servidor simulado |
| `AI_MODEL`, `AI_TIMEOUT_MS` | IA | Modelo confirmado na documentação da API; `AI_TIMEOUT_MS` deve ficar abaixo do `stop_grace_period` do Worker (150 s), com folga para gravar o resultado. Vale para cada chamada, e cada redação faz duas: até 60000 cabe a redação inteira |
| `AI_PRICE_INPUT_PER_M`, `AI_PRICE_CACHED_INPUT_PER_M`, `AI_PRICE_OUTPUT_PER_M` | Cálculo de custo | 1,00 / 0,05 / 5,00 em 30/10/2026 |
| `AI_MONTHLY_BUDGET_USD` | Orçamento mensal da IA | Opcional; hoje só alimenta `ai_monthly_budget_usd` (o freio depende de aprovação) |
| `ESSAY_MONTHLY_LIMIT` | Cota por mês | 5 (D9) |
| `ESSAY_MONTHLY_FAILED_LIMIT` | Envios por mês sem gasto da cota | 10 |
| `ESSAY_DAILY_SUBMISSIONS` | Envios em 24 horas | 10 |
| `ESSAY_MAX_PAGES` | Páginas por redação | 4 |
| `ESSAY_IMAGE_MAX_BYTES` | Tamanho de cada foto | 8 MiB (medir em aparelhos) |
| `STORAGE_ENDPOINT`, `STORAGE_REGION` | Endereço e região do armazenamento compatível com S3, na API e no Worker | HTTPS; HTTP só para um servidor local |
| `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` | Credencial do armazenamento | **Segredo**; só na API e no Worker |
| `PHOTO_BUCKET_NAME` | Bucket das fotos das redações | Sem ela, o envio responde `503` (§7.5). O mesmo valor na API e no Worker |
| `CONTENT_BUCKET_NAME` | Bucket das imagens das provas, na API e em `content:publish` | Separado do das fotos. Sem ela, só o conteúdo sem imagem é publicado e lido (§9.9) |
| `CONTENT_CACHE_DIR` | Pasta do cache das imagens das provas, só na API | Obrigatória com `CONTENT_BUCKET_NAME`; o processo precisa poder gravar nela |
| `ESSAY_TRANSCRIPT_MAX_CHARS` | Limite técnico da transcrição, no Worker | 10.000. Cerca de três vezes uma redação longa de uma página. Substitui `ESSAY_MAX_CHARS`, que não é mais lida |
| `ESSAY_WORKER_CONCURRENCY`, `ESSAY_RATE_LIMIT_PER_MIN` | Worker | Propostas iniciais a calibrar |
| `AI_PROMPT_VERSION` | Versão do prompt de correção usada pelo Worker | Precisa estar registrada em `infrastructure/ai/prompts`; sem ela a fila `essay-correction` não é consumida. Deixe vazia em produção até a comparação com corretores (§10.4) |
| `EXPO_ACCESS_TOKEN` | Push | **Segredo**, opcional; só no ambiente do Worker. Exigido apenas se a segurança reforçada de push estiver ligada no projeto do Expo |
| `METRICS_PORT` | Métricas | Porta interna; padrão `9464` |
| `GIT_SHA` | Versão em execução | Devolvida no corpo do `/readyz` (`version`); definida pela entrega |
| `SENTRY_DSN` | Erros | Público por natureza; entra com o Sentry no B6 |
| `TEST_DATABASE_URL`, `TEST_REDIS_URL` | Testes de integração | Só instâncias descartáveis: os testes recriam os esquemas e esvaziam o Redis |
| `TEST_STORAGE_ENDPOINT`, `TEST_STORAGE_ACCESS_KEY_ID`, `TEST_STORAGE_SECRET_ACCESS_KEY` | Testes de integração das fotos | Só um servidor descartável: cada suíte cria um bucket. `TEST_STORAGE_REGION` é opcional, com padrão `us-east-1` |

## 19. Ordem de implementação e critérios de aceite

Os marcos `F#` e `D#` referem-se aos guias do Front-End e do DevOps.

| Marco | Escopo | Critério observável | Depende de |
| --- | --- | --- | --- |
| B0 | Fundação: aprovação de P2, P3, P6, P7 e P8; `backend/package.json`, `tsconfig.json`, `lint`, `typecheck`, `test`; Compose de desenvolvimento (Postgres e Redis) | `npm run typecheck`, `lint` e `test` passam; um arquivo `.ts` executa no Node 24 com o alias para `contracts/` | — |
| B1 | Persistência: esquemas `write` e `read`, migrações, papéis, `command_log`, outbox | Migração aplica e reverte em banco limpo; idempotência testada com concorrência | B0 |
| B2 | API e autenticação: Fastify, modelo de erro, login Google e Apple, refresh rotativo, `GetEntitlements` | Casos do §17 de API e autenticação passam; login real em aparelho com a API de desenvolvimento | B1, D1 |
| B3 | Comandos rápidos, relay, BullMQ e projeções (`AnswerQuestion`, `RecordRoutineProgress`) | Comando gravado, publicado e projetado uma única vez, mesmo com Redis derrubado durante o envio | B2 |
| B4 | Redação: `SubmitEssay` com Premium e cota, Worker, `AiPort`, `ai_usage`, `dead-letter` | Todos os testes do §7 e §10 passam; ponta a ponta com IA falsa; uma chamada real à IA, com o prompt e a rubrica do produto, verificada e registrada | B3 e rubrica |
| B5 | Simulados: `CompleteMockExam`, Worker de simulados | Fluxo do §8.2 da arquitetura verificado | B4 e regras de simulado |
| B6 | Observabilidade e endurecimento: métricas, alertas, Sentry, freio orçamentário (se aprovado), papéis de banco, rate limit | Painéis e alertas ativos em D5; falha forçada de IA gera alerta | B4, D5 |
| B7 | Carga e prontidão | Testes de carga do §17 executados na VM, valores de tentativas, retenção e concorrência calibrados e registrados | B6, D3 |

## 20. Checklist de entrega e pendências

### 20.1 Definição de pronto de uma tarefa de back-end

- Altera apenas os arquivos necessários e respeita as regras do §4.1; sem barramento genérico nem abstração de uso único.
- Fronteira nova testada em sucesso, inválido, ausente e falha; `typecheck`, `lint` e `test` executados com os resultados informados.
- Sem segredo, sem texto de redação nem token em log; sem dado inventado.
- Contrato novo aprovado e adicionado a `contracts/` como tipo; esquema `zod` com `satisfies`.
- Documentos alinhados e PDFs regenerados quando houve mudança de decisão; commit no padrão `(tipo): Frase no passado`, sem mencionar ferramentas de assistência.

### 20.2 Pendências que bloqueiam trabalho

| Pendência | Quem decide | Bloqueia |
| --- | --- | --- |
| Aprovação de P1, P2, P3, P6, P7, P8 e P9 | Responsável pelo produto | B0 em diante |
| Exceção de `GetEntitlements` (leitura do write store) | Arquiteto responsável | B2 |
| Contas nas lojas e no RevenueCat, com produtos, chaves e aviso cadastrados (§14) | Produto e DevOps | Premium real em produção |
| Comparação das notas da `enem-v1` com as de corretores (§10.7): quem corrige, o tamanho da amostra autorizada e o critério de aceite | Produto | Ativar a correção em produção |
| Texto da tela de consentimento | Produto e jurídico | Trocar a versão provisória (§7.6) |
| Bucket, credencial e regra de ciclo de vida das fotos | DevOps, com a conta do produto | Envio real em produção (§7.5) |
| Limite de taxa da conta na OpenAI e tokens por imagem | Equipe do backend | B4 |
| Conteúdo do acervo, com o parecer sobre o Enem e as autorizações da Fuvest e da Comvest | Produto e jurídico | Questões, temas e simulados com dados reais |
| Premium de teste (§14), textos dos avisos e envio a quem não escolheu a preferência de avisos (§21.5) | Produto | Merge da implementação, já pronta |
| LGPD: base legal e retenção | Produto e jurídico | Dados pessoais em produção |
| Janela da cota (mês corrido) e política de tolerância do relógio | Produto | B4 |

## 21. Estado da implementação

Atualizado em 08/11/2026. Aprovados pelo responsável pelo produto nesta etapa: P1 (login com Google e Apple), P2, P3, P6, a parte de backend de P7 e P8 (Vitest, `lint` e `typecheck` em `backend/`) e a exceção de `GetEntitlements` (§14). O Sentry (P9) ficou para o B6.

### 21.1 Marcos

| Marco | Situação | Observação |
| --- | --- | --- |
| B0 | Feito | `npm run typecheck`, `lint` e `test` passam em `backend/`; o Node 24 executa `src/bootstrap/*.ts` direto. O Compose de desenvolvimento (`infra/compose.dev.yml`) é do guia de DevOps. |
| B1 | Feito | Migrações `0000_initial_schema` (§5) e `0001_database_roles` (§16). O drizzle-kit não gera reversão: as migrações só avançam (expandir e depois contrair). |
| B2 | Feito | O login real em aparelho depende do app (F#) e dos identificadores de cliente do Google e da Apple. |
| B3 | Feito | O projetor de desempenho está bloqueado (§21.3). |
| B4 | Feito, exceto a chamada real à IA | Ver §21.6 e §21.9. |
| B5 | Feito, sem conteúdo publicado | `CompleteMockExam`, Worker e resultado prontos (§9.8). Falta carregar provas (§9.9). |
| B6 | Parcial | Logs, métricas e papéis de banco feitos; Sentry, alertas e freio orçamentário pendentes. |
| B7 | Não iniciado | Depende do D3 (VM). |

### 21.2 Decisões tomadas na implementação

- **Dependências.** Além da pilha do §3 entraram `@types/node` (exigido pelo `tsconfig.json` do §4.3) e `vite` (dependência par obrigatória do Vitest 5, que não a instala sozinho). `@fastify/cors` não foi instalado, porque o CORS fica desligado (§12.4).
- **Configuração do Vitest.** Os imports de `@contracts/*` são só de tipo e somem antes da execução, então os testes não precisam do alias. O `vitest.config.ts` só desliga a execução de arquivos em paralelo, porque os testes de integração recriam os esquemas do mesmo banco de teste.
- **Regras de camada no lint.** O `eslint.config.js` aplica as regras do §4.1 com `no-restricted-imports`. `application` e `workers` usam só portas (`QueuePort`, `Logger`, `AiPort`); BullMQ, pino e o SDK da OpenAI ficam em `infrastructure`.
- **`NOT_FOUND` no `ErrorCode`.** O `404` de `GetEssay` (§1.7) precisava de um código, que foi adicionado em `contracts/api-error.ts`. O §1.7 dos guias de Front-End e DevOps deve receber a mesma linha.
- **Códigos de falha da redação.** São `IMAGE_UNREADABLE`, `NO_ESSAY_TEXT`, `CONSENT_REVOKED`, `AI_REJECTED`, `AI_INVALID_OUTPUT` e `PROCESSING_FAILED` (`EssayFailureCode` em `contracts/queries/get-essay.query.ts`). `GetEssay` expõe só o código, nunca o erro do provedor.
- **Identificadores reutilizados.** Um `essayId` ou `mockExamId` já usado por outro comando é recusado com `400 VALIDATION_FAILED`, e a transação inteira é desfeita (a cota volta).
- **Respostas e rotina.** `AnswerQuestion` e `RecordRoutineProgress` usam o `commandId` como identificador do registro, porque um comando registra um fato. `answered_at` e `recorded_at` vêm do `issuedAt`, porque o aluno pode ter agido offline. A tolerância a relógio absurdo continua com o produto (§12.2).
- **Projeções leem o write store.** Os projetores de `essay_view` e `mock_exam_view` carregam o estado atual do agregado e aplicam a versão dele. Assim, o resultado da correção não passa pelo Redis e um evento atrasado não regride a linha.
- **Prompt de correção.** `infrastructure/ai/prompts/essay-correction.prompt.ts` define o formato de uma versão de prompt (instruções, montagem da entrada, formato de saída e esquema `zod`) e o registro das versões. Sem `AI_PROMPT_VERSION` com uma versão registrada, o Worker não consome `essay-correction`, e as redações aceitas aguardam na fila.
- **Readiness.** `/readyz` testa Postgres e Redis, como pede o §12.1. Com o Redis fora do ar, a API continua aceitando comandos, mas `/readyz` responde `503`; o healthcheck do DevOps deve levar isso em conta.
- **Limite de taxa** em memória por processo: 300 por minuto global e 20 por minuto em `/v1/auth/*`, valores a calibrar no B7. Usar o Redis faria a API depender dele.
- **`trustProxy`** confia apenas em endereços privados (`loopback,uniquelocal`), porque a API só é alcançável pela rede interna do Compose.
- **`bodyLimit`** é fixo em 64 KiB, porque as fotos vão direto ao armazenamento.
- **Imagem de produção.** O backend foi validado com o `Dockerfile` do DevOps (`npm ci --omit=dev --ignore-scripts`): as dependências de produção funcionam sem scripts de instalação (o `msgpackr-extract`, opcional do BullMQ, cai na implementação em JavaScript). Na imagem, `migrate`, a API, o Worker e o relay subiram contra Postgres 18 e Redis 8.2; `/readyz` respondeu `200` com a versão e as métricas apareceram na porta `9464`.
- **Papéis de banco.** A migração `0001` cria os papéis de grupo `aprova_api` (API e relay) e `aprova_worker`, sem login. Os usuários de login e as senhas ficam com o DevOps: cada login recebe o papel com `GRANT aprova_api TO <login>` (ou `GRANT aprova_worker`). As migrações rodam sempre com o mesmo papel dono dos esquemas (`aprova_admin` no Compose), porque os `ALTER DEFAULT PRIVILEGES` da `0001` valem para os objetos criados por esse papel. Como a API serve comandos e consultas no mesmo processo, não há papel separado para consultas. O teste `test/integration/database-roles.test.ts` cria logins nesses grupos, como faz `infra/scripts/create-db-logins.sh`, e roda com eles o login, o refresh, os comandos, o relay (inclusive o reconciliador e a limpeza do outbox), os Workers e as consultas. O teste também confirma que a API não grava no read store, que os Workers não apagam no write store e que nenhum dos dois altera o esquema.
- **Integração com o app e com a operação (08/11/2026).** Depois dos merges do Front-End e do DevOps no `development`, o backend foi conferido contra o que eles usam:
  - as rotas e os corpos de autenticação que o app chama, e o `sub` do token de acesso, de onde o app tira o `userId`;
  - os nomes de métricas dos alertas em `infra/observability/alerts.yml`;
  - as variáveis de `infra/env/*.example` (uma variável vazia no arquivo vale como ausente);
  - o job `backend` do `ci.yml`.

  Nada precisou mudar no código. A variável `SENTRY_DSN` já está nos arquivos de ambiente, mas o backend ainda não a lê, porque o P9 não foi aprovado. Enquanto `AI_PROMPT_VERSION` não estiver definida, o alerta de atraso da fila `essay-correction` dispara, porque as redações ficam guardadas na fila.
- **Republicação de job falho.** Se a última tentativa falhar sem que a falha possa ser gravada (banco fora do ar) ou se o BullMQ desistir de um job travado, a redação fica em `processing`, e o job falho continua retido (`removeOnFail`) com o mesmo `jobId`. Por isso, ao publicar, o adaptador procura o job: se ele estiver falho, volta para a fila com as tentativas zeradas (`job.retry`), em vez de a publicação ser ignorada. Assim o reconciliador do §8.4 recupera o caso.
- **Saídas inválidas da IA.** O limite (proposta: 2) conta as respostas da IA registradas em `ai_usage` para a redação, em cada passo, e não todas as tentativas. Tempos limite e erros `5xx` não consomem esse limite.
- **Erros de configuração da OpenAI** (`401`, `403`, `404`: chave, permissão ou modelo) são tratados como transitórios. Eles não marcam a redação como recusada pelo conteúdo; se persistirem até a última tentativa, a redação termina como `PROCESSING_FAILED`, com a cota devolvida.

- **Payload de `RecordRoutineProgress`.** Passou de objeto livre a sessão de foco (`method`, `startedAt`, `focusSeconds`, `breakSeconds`, `completed`). `breakSeconds` é o tempo com o cronômetro pausado durante o foco, sem o descanso entre ciclos. Nenhum cliente da `development` usava o comando.
- **Atualização parcial do perfil.** O `UPDATE` só toca os campos enviados, numa única instrução, então duas atualizações simultâneas não se anulam. `null` é recusado: ausente é "não mudou".
- **Limites técnicos do cronograma.** No máximo 100 blocos e 120 caracteres por título. Não são regra de produto. O `bodyLimit` de 64 KiB pode recusar antes um cronograma perto desses máximos.
- **Configurações do Pomodoro** ficam no perfil, com os intervalos da tela de configuração.

### 21.3 O que continua bloqueado

| Item | Bloqueio |
| --- | --- |
| Envio de lembretes do cronograma, XP, sequência e conquistas | Regras não definidas pelo produto |
| Publicação de questões com imagem | Bucket e credenciais na Oracle (§9.9) e direito de uso de cada item |
| Chamada real à IA e correção em produção | Comparação com corretores (§10.7) e chave da OpenAI |
| Envio real das fotos | Bucket e credencial na Oracle (§7.5) |
| Correção da Fuvest e de outros vestibulares | Rubrica não aprovada |
| Freio orçamentário (`AI_MONTHLY_BUDGET_USD`) | Aprovação (§10.5) |
| Sentry (P9) | Marco B6 |
| Envio real de push | Credenciais do Firebase e da Apple e build de desenvolvimento |
| Venda do Premium | Contas nas lojas e no RevenueCat (§14) e compra no app |
| Revogação automática do acesso na Apple, pronta (§21.21) | Chave privada da Apple no servidor |
| Página de exclusão de conta na web, exigida pelo Google Play | Hospedagem e identificadores de login da web |
| Cópia periódica dos registros de exclusão para fora do banco | Agendamento pelo DevOps |
| Prazos de retenção, inclusive os da limpeza periódica (§8.4) | LGPD |

### 21.4 Validação

Executados em `backend/` em 02/11/2026 e repetidos em 08/11/2026:

- `npm run typecheck`, `npm run lint` e `npm test`: 79 testes passando, dos quais 11 de integração. Os testes de integração rodaram contra contêineres descartáveis de `postgres:18` e `redis:8.2` (AOF ligado, `noeviction`).
- A integração cobre:
  - migrações em banco limpo;
  - duas submissões simultâneas com 4 usos, das quais só uma passa;
  - reenvio concorrente do mesmo `commandId`, que gera um único efeito;
  - conflito de payload;
  - devolução da cota sem ficar negativa;
  - projeção que ignora versão antiga;
  - o reconciliador;
  - `jobId` duplicado ignorado pelo BullMQ;
  - republicação de job falho de volta à fila;
  - o fluxo do §8.1 com IA falsa, do `202` até o `GetEssay` com `completed`;
  - o mesmo fluxo com os logins restritos de `aprova_api` e `aprova_worker`, além das recusas de privilégio (código `42501`).
- `npm run db:migrate` aplicou as migrações num banco novo e foi executado de novo sem erro: 15 tabelas em `write` e `read` e os papéis `aprova_api` e `aprova_worker`.
- A API e o Worker também foram iniciados com Postgres e Redis inacessíveis: `/healthz` respondeu `200`, `/readyz` `503` e as rotas autenticadas `401`, e `/metrics` serviu as métricas.

Para repetir a integração localmente, suba instâncias descartáveis e defina `TEST_DATABASE_URL` e `TEST_REDIS_URL` antes de `npm test`. Os testes recriam os esquemas e esvaziam o Redis.

Sem verificação até aqui: login real com Google e Apple, chamada real à IA, comportamento sob carga (B7) e a subida no servidor de produção (guia de DevOps). A imagem de produção foi validada localmente (§21.2).

### 21.5 Histórico e avisos (27/12/2026)

Implementados, com os contratos aprovados pelo responsável pelo produto em 27/12/2026: `GetEssayList`, `RegisterPushToken`, remoção do aparelho no logout e a fila e o Worker `notifications` (§9.7).

Implementados, mas ainda sem a aprovação dele:

- o Premium de teste (§14);
- os textos dos avisos: "Redação corrigida", "Não foi possível corrigir sua redação" e "Simulado processado", com a frase que os acompanha;
- o envio de avisos a quem deu a permissão no aparelho, mas não escolheu a preferência.

- **`RegisterPushToken` não publica evento.** É um comando técnico: nada consumiria o evento, e o token não deve sair do banco.
- **A chave de `write.push_tokens` é o token**, e não o par usuário e token do esboço original. Quando outra conta entra no mesmo aparelho, o token muda de dono e a conta anterior deixa de receber avisos nele.
- **Migração `0002_push_tokens`.** Só acrescenta a tabela, o índice e a permissão de remoção para `aprova_worker`. Para desfazer:

```sql
DROP TABLE write.push_tokens;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1798393579941;
```

Validação em `backend/`, com Node 24.24, PostgreSQL 18.7 e Redis 8.2.13 descartáveis:

- `npm run typecheck`, `npm run lint` e `npm test`: 119 testes passando, nenhum pulado.
- A migração foi aplicada, desfeita com o SQL acima e aplicada de novo.
- A API, o relay e o Worker foram iniciados e atenderam o registro do aparelho, o envio de redação e a lista. Uma falha forçada do banco não levou o token nem o texto para o log.
- **Não verificado:** envio real pelo Expo. O adaptador foi testado contra um servidor local falso, porque faltam credenciais e build de desenvolvimento.

Com a frente de perfil, cronograma e foco (migração `0003_study_profile_schedule_focus`) sobre esta, no mesmo ambiente: 161 testes passando, nenhum pulado.

### 21.6 Redação por foto, consentimento e correção do Enem (27/12/2026)

Aprovados pelo responsável pelo produto em 27/12/2026: envio só por foto, 5 correções por mês, consentimento antes da primeira foto, critérios e notas do Enem, texto de até 7 linhas sem gasto da cota e teto de 10 envios com falha por mês. A especificação técnica da foto (limites, prazo das imagens e armazenamento) também foi aprovada nesse dia, e o armazenamento está no §21.9.

- **Mudança incompatível.** `SubmitEssay` perdeu o campo `text`. Como não há servidor em produção, o contrato foi trocado no mesmo lugar: app e backend precisam entrar juntos.
- **Migração `0005_essay_photo_and_consents`.** Cria `write.consents` e acrescenta colunas. As novas colunas de tema e páginas aceitam nulo por causa das redações anteriores. As falhas antigas são marcadas como cota devolvida.
- **Revogação com redação na fila.** A regra do §7.6 e o código `CONSENT_REVOKED` ainda esperam aprovação.
- **Janela de 10 minutos.** A autorização de envio continua válida depois do `202`, então uma página ainda pode ser trocada até o Worker ler. Aceito pela especificação.
- **`schema-base.ts`.** `write`, `read` e `users` saíram de `schema.ts` para que os arquivos de esquema referenciem uns aos outros sem ciclo de imports.

Para desfazer a `0005`, com a API e os Workers parados e o código anterior pronto para subir:

```sql
BEGIN;
DROP TABLE write.consents;
ALTER TABLE read.essay_view DROP COLUMN theme_id, DROP COLUMN transcript;
ALTER TABLE write.ai_usage DROP COLUMN step;
ALTER TABLE write.essays DROP COLUMN theme_id, DROP COLUMN theme_version,
  DROP COLUMN page_count, DROP COLUMN quota_refunded;
UPDATE write.essays SET text = '' WHERE text IS NULL;
ALTER TABLE write.essays ALTER COLUMN text SET NOT NULL;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1798401402144;
COMMIT;
```

A reversão **apaga os consentimentos registrados** e o tema de cada redação. Depois que houver aceites reais, faça uma cópia de `write.consents` antes.

Validação em `backend/`, com PostgreSQL 18 e Redis 8.2 descartáveis:

- `typecheck` e `lint` sem erros; 233 testes passando, dos quais 39 de integração.
- A `0005` foi aplicada sobre um banco na `0004` com redações, desfeita e reaplicada. O esquema ficou igual em cada ponto, e nenhuma redação se perdeu.
- A API e o Worker subiram como processos. O pedido de envio de página respondeu, em sequência, `PREMIUM_REQUIRED`, `CONSENT_REQUIRED` e, depois do aceite, `503` por falta do armazenamento.

Sem verificação: precisão da transcrição e das notas com o modelo real, tokens por imagem, envio real ao armazenamento. Os testes usam IA e armazenamento falsos; que a IA mantém os erros do aluno e ignora pedidos escritos na folha só se confirma com chamadas reais.

### 21.7 Acervo de provas e simulados (27/12/2026)

Aprovados pelo responsável pelo produto em 27/12/2026: temas e questões de provas anteriores, conforme o vestibular escolhido. Implementados as consultas do acervo, a carga por operador (§9.9), as respostas de treino e a correção de simulados (§9.8). Não há migração além da `0004`.

O banco começa sem conteúdo: as consultas do acervo devolvem listas vazias até a primeira publicação.

Validação em `backend/`, com PostgreSQL e Redis descartáveis: `typecheck` e `lint` sem erros; 268 testes passando, nenhum pulado. O conteúdo dos testes é fictício. Sem verificação: carga de uma prova real.

### 21.8 Exclusão de conta (27/12/2026)

A exclusão com apagamento de todos os dados foi aprovada pelo responsável pelo produto em 27/12/2026. A rota, o payload, os eventos e o erro `ACCOUNT_DELETING` ainda esperam aprovação, junto com os prazos da limpeza periódica.

A migração `0006_account_deletion` cria `write.account_deletions`, `users.status` e a função `write.erase_account`, e deixa `ai_usage.essay_id` aceitar nulo. Para desfazer, exporte antes os registros de exclusão, espere as exclusões em andamento e pare a API, os Workers e o relay. O script para sozinho se houver exclusão em andamento, e as contas já excluídas não voltam:

```sql
BEGIN;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "write"."users" WHERE status = 'deleting')
    OR EXISTS (SELECT 1 FROM "write"."account_deletions" WHERE completed_at IS NULL OR revocation IS NOT NULL) THEN
    RAISE EXCEPTION 'Há exclusões em andamento: espere que terminem';
  END IF;
END $$;
DROP FUNCTION "write"."erase_account"(uuid);
DROP TABLE "write"."account_deletions";
ALTER TABLE "write"."users" DROP COLUMN "status";
-- Os custos sem vínculo recebem um identificador que não aponta para nenhuma redação.
UPDATE "write"."ai_usage" SET "essay_id" = gen_random_uuid() WHERE "essay_id" IS NULL;
ALTER TABLE "write"."ai_usage" ALTER COLUMN "essay_id" SET NOT NULL;
DELETE FROM "write"."outbox" WHERE event_type IN ('AccountDeletionRequested', 'AccountDeleted')
  OR envelope #>> '{payload,original,type}' = 'AccountDeletionRequested';
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1798410388534;
COMMIT;
```

Validação em `backend/`, com PostgreSQL 18 e Redis 8.2 descartáveis: `typecheck` e `lint` sem erros; 300 testes passando, dos quais 55 de integração. A `0006` foi aplicada, desfeita e reaplicada num banco vazio, com o esquema igual no fim.

Sem verificação: revogação real na Apple (§21.21) e apagamento de fotos num armazenamento real.

### 21.9 Armazenamento das fotos (27/12/2026)

A especificação do envio por foto foi aprovada pelo responsável pelo produto em 27/12/2026, com as bibliotecas `@aws-sdk/client-s3` e `@aws-sdk/s3-presigned-post`. O adaptador do §7.5 está implementado, sem mudança nos contratos e sem migração.

Validação em `backend/`, com PostgreSQL 18, Redis 8.2 e um servidor MinIO local, todos descartáveis:

- `typecheck` e `lint` sem erros; 311 testes passando, dos quais 62 de integração.
- O armazenamento recusou tamanho diferente do assinado, outro tipo, outra chave, assinatura alterada, autorização vencida e leitura sem credencial.
- A API, o relay e o Worker rodaram juntos: duas páginas enviadas pela autorização, `ESSAY_PAGES_MISSING` antes da segunda, `202` depois dela e, com a exclusão da conta, nenhuma foto no bucket. Nenhum log trouxe a credencial, a assinatura ou o token.
- `npm audit` mostra os mesmos 17 alertas de antes das bibliotecas novas, e nenhum vem delas.

Sem verificação na Oracle: o POST pré-assinado, a listagem e a exclusão com a API compatível dela, as permissões da credencial e a regra de ciclo de vida. Antes de liberar o envio, repita `test/integration/essay-images.test.ts` contra ela, com `TEST_STORAGE_REGION` e uma credencial só de teste. A suíte cria o próprio bucket e não o apaga.

### 21.10 Imagens das provas (27/12/2026)

O armazenamento num bucket privado separado, com as imagens servidas pela API, foi aprovado pelo responsável pelo produto em 27/12/2026. A rota ainda espera aprovação no merge. Não há biblioteca nova além das do §21.9.

A migração `0007_content_assets` cria `read.content_asset_view`. Para desfazer, retire antes as provas e os temas com imagem, pare a API, os Workers e o relay e volte o código para a versão anterior:

```sql
BEGIN;
DROP TABLE "read"."content_asset_view";
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1798413386222;
COMMIT;
```

Se a `0007` for reaplicada, a tabela volta vazia: publique uma versão nova dos itens com imagem.

Validação em `backend/`, com PostgreSQL 18, Redis 8.2 e um servidor MinIO local, todos descartáveis:

- `typecheck` e `lint` sem erros; 339 testes passando, dos quais 72 de integração.
- A API, o relay e o Worker rodaram juntos, com os papéis restritos do banco: a publicação foi recusada sem armazenamento e com ele fora do ar, a imagem do item liberado foi servida igual à enviada, a do item pendente respondeu `404`, e a retirada passou a responder `404`.
- As imagens dos testes são inventadas.

Sem verificação na Oracle: as permissões das duas credenciais e a leitura e a gravação com a API compatível dela. Antes da primeira publicação com imagem, repita `test/integration/content-images.test.ts` contra ela, com uma credencial só de teste. A suíte cria o próprio bucket e não o apaga.

### 21.11 IA simulada (28/12/2026)

O servidor simulado e a trava contra o uso em produção estão no §17.1. Não há biblioteca nova, contrato novo nem migração. A API, o relay e o Worker rodaram juntos contra ele, com PostgreSQL 18, Redis 8.2 e um servidor MinIO locais, em seis cenários: correção normal, erro `500` seguido de sucesso, demora seguida de sucesso, folha ilegível, texto curto e recusa da IA.

A simulação confere o fluxo e o formato, nunca a qualidade da correção. A chamada real à IA continua sem verificação.

### 21.12 Desempenho e revisão de erros (28/12/2026)

As regras de revisão, a amostra mínima por matéria e a ausência de nota estimada são propostas e esperam aprovação no merge. Não há biblioteca nova nem comando ou evento novo.

A migração `0008_question_progress` cria `read.question_progress` e dois índices, um em `write.practice_answers` e outro em `write.mock_exams`. Depois dela, suba os Workers novos e rode `npm run progress:rebuild` (§11.1). Para desfazer, pare a API e os Workers e volte o código para a versão anterior; nenhuma resposta se perde:

```sql
BEGIN;
DROP TABLE "read"."question_progress";
DROP INDEX "write"."practice_answers_user";
DROP INDEX "write"."mock_exams_user";
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1798459608466;
COMMIT;
```

### 21.13 Questões no app (28/12/2026)

O texto das questões no app, com as imagens pela API, é pedido do responsável pelo produto, de 28/12/2026. O formato do pacote, a consulta de diferenças e a aceitação de resposta a questão retirada esperam aprovação no merge. Não há biblioteca nova.

A migração `0009_content_revision` cria duas tabelas de leitura e três colunas; o que já estava publicado entra na revisão 1. Para desfazer, pare a API e os Workers e volte o código para a versão anterior. Um app que já use o pacote deixa de receber correções até a `0009` voltar:

```sql
BEGIN;
DROP TABLE "read"."content_revision";
DROP TABLE "read"."question_removal_view";
ALTER TABLE "read"."exam_paper_view" DROP COLUMN "revision";
ALTER TABLE "read"."question_view" DROP COLUMN "revision", DROP COLUMN "requires_connection";
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1798460160628;
COMMIT;
```

As consultas `GetExamPaperList`, `GetExamPaperQuestions`, `GetPracticeQuestions` e `GetTopicList` continuam no ar. Podem sair quando nenhuma versão do app as usar.

### 21.14 Comparação com corretores (28/12/2026)

O comando do §10.7 está pronto, sem biblioteca nova, contrato novo nem migração. As regras dos dois passos da correção saíram de `worker.ts` para `bootstrap/ai.ts`, e o Worker e o comando usam as mesmas.

Validação em `backend/`, com PostgreSQL 18, Redis 8.2 e um servidor MinIO local: `typecheck` e `lint` sem erros, 431 testes passando e o fluxo do §21.11 repetido. As redações e as notas dos testes são inventadas, então nada aqui diz se a `enem-v1` corrige bem.

### 21.15 Assinatura no servidor (28/12/2026)

Prontos o domínio, a tabela, a regra da loja para o plano e a sincronização pela `SubscriptionProviderPort`. O adaptador veio depois (§21.18). `GetEntitlements` ganhou o campo `subscription`. As regras do §14 são propostas e esperam aprovação no merge. Não há biblioteca nova.

A migração `0010_subscriptions` cria `write.subscriptions` e a inclui em `write.erase_account`. Para desfazer, volte o código para a versão anterior, rode de novo o corpo da função da migração `0006` com `CREATE OR REPLACE FUNCTION` e depois:

```sql
BEGIN;
DROP TABLE "write"."subscriptions";
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1798480402071;
COMMIT;
```

As linhas de `write.entitlements` ficam e vencem na própria validade.

### 21.16 Relatos de problemas (28/12/2026)

O botão de relato e a consulta por API são pedido do responsável pelo produto, de 28/12/2026. O limite de 20 por dia, a guarda de 12 meses e o acesso por chave de equipe são propostos e esperam aprovação no merge. Não há biblioteca nova.

A migração `0011_feedback` cria `write.feedback` e a inclui em `write.erase_account`. Para desfazer, volte o código para a versão anterior, rode de novo o corpo da função da migração `0010` com `CREATE OR REPLACE FUNCTION` e depois o script abaixo, que **apaga os relatos**:

```sql
BEGIN;
DROP TABLE "write"."feedback";
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1798480768033;
COMMIT;
```

### 21.17 Página web de exclusão de conta (28/12/2026)

O servidor aceita a página com login (§12.4 e §13.1), desligada até haver configuração. Não há migração nem biblioteca nova. Pontos para quem fizer ou configurar a página:

- **A página entra com `createIfMissing: false`** (§13.1). Quem usar um login diferente do app recebe `404` `ACCOUNT_NOT_FOUND`, sem criar conta. Sem esse campo, o login cria uma conta vazia, a página a exclui, e a do app continua. O campo e o código de erro entraram nos contratos e esperam aprovação.
- O Services ID precisa estar ligado ao identificador principal do app na Apple, para o `sub` ser o mesmo nos dois logins. Sem verificação com contas reais.
- Na Apple, um código de autorização obtido na página pertence ao Services ID. A revogação (§9.10) só conhece o identificador do app, então a página não deve mandar o código: ele seria recusado, e a conta seria excluída sem revogar o acesso.

### 21.18 RevenueCat (28/12/2026)

O RevenueCat foi aprovado pelo responsável pelo produto em 28/12/2026. O servidor fala com ele por HTTP, sem biblioteca nova. Sem as variáveis do §18, nada muda: a rota de avisos não existe e a fila `billing` não é consumida. Esperam aprovação no merge o limite de 10 pedidos por hora, a validade de 24 horas da leitura em carência e os intervalos da conciliação.

Não há migração. Para voltar o código à versão anterior, apague antes os pedidos pendentes, que ela não conhece:

```sql
DELETE FROM "write"."outbox" WHERE event_type = 'SubscriptionSyncRequested'
  OR envelope #>> '{payload,original,type}' = 'SubscriptionSyncRequested';
```

O formato da API foi conferido na documentação do RevenueCat em 28/12/2026, e os testes usam um servidor local com esse formato e dados inventados. **Sem verificação com uma conta real:**

- a resposta verdadeira da API, inclusive a duração dos produtos (sem ela, o plano mensal ou anual sai do tamanho do período) e como chega uma compra reembolsada;
- se o identificador da assinatura continua o mesmo nas renovações, o que a documentação sugere, mas não afirma;
- se uma assinatura ativa pode ser restaurada em outra conta depois de o cliente original ser apagado.

### 21.19 Sequência de dias (28/12/2026)

Prontas a projeção e a consulta `GetStudyStreak` (§11). Não há biblioteca nova nem comando ou evento novo. São propostas e esperam aprovação no merge:

- o que faz um dia contar: 5 questões diferentes, 15 minutos de foco, um simulado concluído ou uma redação enviada;
- a sequência continua valendo até o fim do dia seguinte ao último estudo, sem congelamento nem recuperação;
- o que foi feito sem conexão conta no dia em que aconteceu, mesmo que chegue depois, e pode refazer a sequência.

A migração `0012_study_daily` cria `read.study_daily`, a coluna `write.essays.submitted_at` e um índice em `write.focus_sessions`. Depois dela, suba os Workers novos e rode `npm run progress:rebuild` (§11.1). A redação anterior à migração conta no dia em que o servidor a recebeu. A exclusão de conta apaga as linhas da projeção.

Para desfazer, pare a API e os Workers e volte o código para a versão anterior. Só se perde a hora do envio das redações feitas no intervalo:

```sql
BEGIN;
DROP TABLE "read"."study_daily";
DROP INDEX "write"."focus_sessions_user";
ALTER TABLE "write"."essays" DROP COLUMN "submitted_at";
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1798482079889;
COMMIT;
```

### 21.20 Revisão da rodada 3 (28/12/2026)

A assinatura, os relatos, a página de exclusão e o RevenueCat foram relidos por quem não os escreveu, com a API no ar e os papéis restritos do banco. Corrigidos, cada um com um teste que falhava antes:

- uma falha na releitura das assinaturas ou na limpeza dos relatos interrompia a publicação do outbox inteiro, inclusive de redações e simulados (§8.4);
- texto com o caractere nulo, data fora do intervalo do Postgres e cursor sem UUID davam erro interno (§12.2).

Não há migração, contrato nem biblioteca nova.

### 21.21 Revogação do acesso na Apple (28/12/2026)

A exclusão de conta revoga o acesso do Sign in with Apple, como a Apple pede (§9.10). O adaptador fala com a API REST por HTTP e assina com o `jose`, que já era usado. Sem as variáveis do §18, nada muda. O contrato já previa o código, e não há migração nem biblioteca nova.

O formato foi conferido na documentação da Apple em 28/12/2026 (Token validation, Token revocation, TN3107 e TN3194), e os testes usam um servidor local que confere a assinatura. **Sem verificação com a Apple de verdade**, porque falta a chave. Ao ligar, exclua uma conta de teste que entrou com a Apple e veja se o app some da lista em Ajustes, na conta Apple do aparelho.

### 21.22 Ambiente local completo (28/12/2026)

`./infra/dev/app.sh` sobe o backend inteiro numa máquina de desenvolvimento, com as provas do Enem, a IA simulada (§21.11), um armazenamento de teste e um emissor de login de teste, e abre o app no simulador. O passo a passo está em [`infra/dev/README.md`](../infra/dev/README.md). Nada muda em `backend/src`: a API confere o token de teste pelo mesmo caminho do de verdade, e só o endereço das chaves públicas é trocado, por um arquivo que fica fora da imagem de produção e recusa rodar nela.
