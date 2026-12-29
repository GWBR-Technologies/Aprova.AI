# Implementação Front-End — Aprova.AI

Guia para a equipe do aplicativo Expo (Android e iOS). Reúne tudo o que é preciso saber para implementar o app: decisões, contratos, estrutura de pastas, outbox local, consultas, push, autenticação, telas, acessibilidade, testes, build e publicação. Deriva de `docs/ARQUITETURA.md`; em caso de divergência, o documento de arquitetura prevalece.

## Sumário

1. [Base comum a todas as equipes](#1-base-comum-a-todas-as-equipes)
2. [Ponto de partida e objetivos do front-end](#2-ponto-de-partida-e-objetivos-do-front-end)
3. [Dependências propostas e como adicioná-las](#3-dependências-propostas-e-como-adicioná-las)
4. [Estrutura de pastas, camadas e regras de dependência](#4-estrutura-de-pastas-camadas-e-regras-de-dependência)
5. [Configuração do projeto](#5-configuração-do-projeto)
6. [Comandos e outbox local](#6-comandos-e-outbox-local)
7. [Consultas e consistência eventual](#7-consultas-e-consistência-eventual)
8. [Aviso de eventos: consulta periódica e push](#8-aviso-de-eventos-consulta-periódica-e-push)
9. [Autenticação no app](#9-autenticação-no-app)
10. [Telas e fluxos por contexto](#10-telas-e-fluxos-por-contexto)
11. [Design, acessibilidade e estados de interface](#11-design-acessibilidade-e-estados-de-interface)
12. [Erros, offline e desempenho](#12-erros-offline-e-desempenho)
13. [Segurança e privacidade no app](#13-segurança-e-privacidade-no-app)
14. [Testes](#14-testes)
15. [Build, publicação e atualização](#15-build-publicação-e-atualização)
16. [Ordem de implementação e critérios de aceite](#16-ordem-de-implementação-e-critérios-de-aceite)
17. [Checklist de entrega e pendências](#17-checklist-de-entrega-e-pendências)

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

**Regra.** Apenas usuários com plano `PREMIUM` ativo podem enviar redação para correção por IA, e cada um tem direito a 5 correções por mês (eram 4 até 27/12/2026). A regra é aplicada pelo servidor no comando `SubmitEssay`; o app apenas reflete o resultado.

**Premissas a confirmar com o produto** (nenhuma foi definida na conversa de arquitetura):

- A janela da cota é o mês corrido (do dia 1 às 23h59 do último dia) no fuso `America/Sao_Paulo`, e não 30 dias móveis.
- O plano que não é Premium chama-se `FREE` nos contratos; o nome de exibição é decisão do produto.
- Uma correção já aceita é concluída mesmo que o usuário perca o Premium durante o processamento; novos envios passam a ser rejeitados.
- A cota consumida pertence ao mês em que a redação foi aceita, mesmo que o Worker termine no mês seguinte.

**Como a cota é consumida.** A reserva e a gravação da redação ocorrem na mesma transação do comando. O servidor mantém um contador por usuário e por mês e o incrementa com um `UPDATE` condicional que só tem efeito se o valor atual for menor que 4. Se nenhuma linha for afetada, a cota acabou. Isso é atômico mesmo com envios simultâneos em dois aparelhos.

| Situação | Resultado | Cota |
| --- | --- | --- |
| Usuário sem plano Premium envia redação | `403` e `PREMIUM_REQUIRED`; o app mostra a oferta do Premium. Nada é gravado. | Não consome |
| Premium com a cota esgotada | `403` e `ESSAY_QUOTA_EXCEEDED` com `limit`, `used` e `resetsAt`. Nada é gravado. | Não consome |
| Premium com cota disponível | `202`; a redação e a mensagem de saída são gravadas. | Consome 1 |
| Mesmo `commandId` reenviado (rede ruim) | `202` idêntico ao primeiro. | Não consome de novo |
| Correção termina em falha permanente (`EssayCorrectionFailed`) | O app mostra a falha e a ação de reenviar. | Devolve 1, na mesma transação que grava a falha |
| Falha transitória que acaba corrigindo após novas tentativas | `EssayCorrected`. | Mantém o 1 consumido |
| Virada de mês com a correção em andamento | A correção conclui normalmente. | Fica no mês da submissão |

**O que a interface precisa mostrar.** Para o usuário Premium, quantas correções restam no mês e quando renovam (`used`, `limit` e `resetsAt` vêm da consulta de direitos, §1.7). Para quem não é Premium, a oferta do Premium no ponto de envio da redação; o texto e o preço dependem do produto e não são inventados aqui. Em ambos os casos a informação vem do servidor, nunca de contagem local.

**Testes exigidos para esta regra** (back-end, com apoio do front-end nas telas): usuário sem Premium; Premium com 0, 3 e 4 usos; duas submissões simultâneas com 3 usos (apenas uma passa); reenvio do mesmo `commandId`; falha permanente devolvendo a cota; virada de mês em `America/Sao_Paulo` (por exemplo 31/10 às 23h59 e 01/11 às 00h00 no horário de Brasília); e perda do Premium durante o processamento.

**Em aberto (§1.8 e §14 do documento de arquitetura).** Como o usuário se torna Premium (assinatura, cobrança, preço, período de teste) ainda não foi decidido. A arquitetura isola isso atrás da `EntitlementPort`: o backend só pergunta “qual é o plano deste usuário agora?”. Enquanto a fonte real não existir, nenhuma equipe deve criar um mecanismo de concessão de Premium por conta própria.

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
  pageCount: number; // as páginas são 1..pageCount
};
```

**Comandos iniciais** (§5 do documento de arquitetura): `AnswerQuestion`, `RecordRoutineProgress`, `SubmitEssay` e `CompleteMockExam`. Os campos de negócio de cada payload (identificador da questão, alternativa, tempo, duração e assim por diante) são definidos com o produto antes da implementação; nenhuma equipe os inventa.

**Consultas.** `GET /v1/...`; toda resposta traz `asOf` (ISO 8601 em UTC) com o instante da última projeção aplicada.

| Consulta | Rota | Resposta (resumo) |
| --- | --- | --- |
| `GetEssay` | `GET /v1/essays/{essayId}` | `status` (`processing`, `completed`, `failed`), `result` quando concluída, `failure` quando falhou, `asOf`; `404` enquanto a projeção ainda não foi aplicada |
| `GetEssayList` (aprovada em 27/12/2026) | `GET /v1/me/essays` | Redações do usuário com `status` e data, paginadas, `asOf` |
| `GetEntitlements` | `GET /v1/me/entitlements` | `plan` (`FREE` ou `PREMIUM`) e `essayQuota` (`limit`, `used`, `resetsAt`) ou `null` quando não há direito, `asOf` |
| `GetPerformanceSummary` | `GET /v1/me/performance` | Estatísticas de desempenho do read store, `asOf` |
| `GetMockExamHistory` | `GET /v1/me/mock-exams` | Histórico de simulados, `asOf` |
| `GetMockExamResult` | `GET /v1/mock-exams/{mockExamId}` | `status` e resultado consolidado, `asOf` |

O formato do `result` da redação depende da rubrica (em aberto) e não é definido aqui. O estado `received` do app é do **outbox local** (a API respondeu `202`); no servidor, uma redação aceita já está `processing`, e logo depois do `202` a consulta pode devolver `404` porque a projeção é assíncrona. O app trata esse `404` transitório como “em processamento”.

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

**Comando técnico.** `RegisterPushToken` (idempotente por token) foi aprovado em 27/12/2026; não faz parte do conjunto inicial.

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

As quantidades de tokens abaixo são **estimativas de arquitetura, não medições**: cerca de 3.500 tokens de entrada por correção (texto da redação mais prompt e critérios, dos quais cerca de 1.500 formam um prefixo estável) e 1.000 de saída. A tabela de custo por 1.000 assinantes Premium assume o teto de uso (todos usam as 5 correções do mês, ou seja, 5.000 correções):

| Cenário | Custo por correção | Custo por mês a cada 1.000 assinantes Premium |
| --- | --- | --- |
| Sem cache (3.500 de entrada e 1.000 de saída) | US$ 0,0085 | **US$ 42,50** |
| Prefixo de 1.500 tokens servido do cache em todas as chamadas | US$ 0,0071 | US$ 35,38 |
| Saída de 2.000 tokens, sem cache | US$ 0,0135 | US$ 67,50 |

O custo por assinante fica em no máximo US$ 0,043 por mês no cenário base. Para estimar o custo por mil usuários totais, multiplique pela fração de assinantes: com 10% de Premium, US$ 4,25 a cada 1.000 usuários; com 25%, US$ 10,63. O cache só compensa se o prefixo for reaproveitado: escrever custa 25% a mais que a entrada comum e cada leitura economiza cerca de 95%, então basta uma leitura a cada quatro escritas para valer a pena. Todos os números serão substituídos pelo consumo real registrado pelo Worker (tabela `ai_usage`, guia do Back-End) logo nas primeiras semanas.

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

## 2. Ponto de partida e objetivos do front-end

Hoje o app é uma tela vazia em `src/app/App.tsx`, registrada por `index.ts`. Não há navegação, cliente de rede, persistência, estado de servidor, tema, testes nem lint. Tudo o que está neste guia nasce incrementalmente, seguindo a regra do projeto de criar pastas e arquivos no primeiro uso real.

O front-end tem cinco responsabilidades:

1. Capturar a intenção do aluno como **comando** e entregá-lo ao outbox local, sem nunca perdê-lo (D4).
2. Enviar os comandos à API com `commandId` como chave de idempotência, tratando cada resposta de erro de forma correta (§1.7).
3. Ler **modelos de leitura** pela API de consultas, tratando o atraso (`asOf`) como parte da interface (D8).
4. Descobrir que um processamento terminou (push do Expo e consulta periódica) e atualizar a tela.
5. Mostrar sempre um estado explícito e compreensível, acessível por leitor de tela, nunca só por cor.

O app **nunca** chama a IA, **nunca** guarda chave de API e **nunca** decide se o usuário é Premium ou quantas correções restam: lê isso do servidor (§1.6).

## 3. Dependências propostas e como adicioná-las

Nenhum pacote abaixo está instalado. Cada grupo é uma proposta (P5, P7 e P8, §1.5) que precisa de aprovação explícita antes de entrar no `package.json`. Todos têm licença MIT (verificado no npm em 30/10/2026) e custo zero.

**Regra de instalação.** O npm publica hoje a linha 58 dos pacotes do Expo (por exemplo `expo-sqlite 58.0.14`), enquanto o projeto está na SDK 57. Por isso pacotes do ecossistema Expo são instalados **somente** com `npx expo install <pacote>`, que escolhe a versão compatível com a SDK 57. Em seguida roda-se `npx expo-doctor` para detectar incompatibilidades. Nunca use `npm install expo-...` direto nem `latest`.

| Pacote | Para quê | Como instalar | Observações |
| --- | --- | --- | --- |
| `expo-router` e peers | Navegação por arquivos em `src/app/` | `npx expo install expo-router` | Muda a composição do app (§5.3); aprovar antes |
| `@tanstack/react-query` | Estado de servidor das consultas, cache e consulta periódica | `npm install @tanstack/react-query` | Não é pacote do Expo; versão atual 5.105.0 |
| `expo-sqlite` | Persistência do outbox local | `npx expo install expo-sqlite` | Funciona em Android e iOS |
| `expo-secure-store` | Guardar o refresh token | `npx expo install expo-secure-store` | Keychain no iOS e Keystore no Android |
| `expo-crypto` | `randomUUID()` para `commandId` e identificadores | `npx expo install expo-crypto` | O motor Hermes não oferece `crypto.randomUUID` garantido |
| `@react-native-community/netinfo` | Saber quando a rede volta | `npx expo install @react-native-community/netinfo` | Dispara o envio do outbox |
| `expo-notifications` | Push do Expo e canais Android | `npx expo install expo-notifications` | Push exige build de desenvolvimento, não o Expo Go † |
| `@react-native-google-signin/google-signin` | Login com Google nativo | `npx expo install @react-native-google-signin/google-signin` | Exige plugin de configuração e build nativo |
| `expo-apple-authentication` | Login com Apple | `npx expo install expo-apple-authentication` | Somente iOS |
| `expo-camera` | Fotografar a folha da redação (aprovado em 02/11/2026) | `npx expo install expo-camera` | Plugin em `app.json` só com a permissão de câmera, sem microfone nem leitor de código de barras; exige build de desenvolvimento |
| `@sentry/react-native` | Erros do app (P9) | `npx expo install @sentry/react-native` | Plano gratuito: 5 mil erros por mês |
| `jest-expo`, `@testing-library/react-native` | Testes do app (P7) | `npx expo install jest-expo` e `npm install -D @testing-library/react-native` | Dependências de desenvolvimento |
| `eslint` e `eslint-config-expo` | Script `lint` (P8) | `npx expo lint` configura na primeira execução | Conferir o resultado antes de commitar |

† Comportamento conhecido da documentação do Expo e não reverificado nesta data; confirmar na documentação da SDK 57.

**O app não usa `zod`.** A validação em tempo de execução fica no backend (P6). No app, os tipos de `contracts/` bastam, porque o app produz os comandos por código tipado e consome respostas do próprio servidor. Se algum dia for necessário validar respostas no app, isso volta a ser uma proposta nova.

**Uma proposta por PR.** Cada aprovação gera um commit separado (`(deps): Adicionado expo-sqlite para o outbox local`), com a justificativa em uma frase e o resultado de `npx expo-doctor`.

## 4. Estrutura de pastas, camadas e regras de dependência

A estrutura alvo está em `docs/ARQUITETURA.md` (§10). Para o front-end:

```text
index.ts                    # Entrada (muda se o Expo Router for aprovado, §5.3)
src/
├── app/                    # Composição: providers e navegação (ou rotas, com Expo Router)
├── features/
│   ├── questions/          # Responder questões
│   ├── routine/            # Rotina de estudo
│   ├── mock-exams/         # Simulados
│   ├── essay/              # Redação
│   │   ├── commands/       # submit-essay.command.ts, record-consent.command.ts
│   │   ├── queries/        # use-essay.query.ts, use-essay-quota.query.ts, essay.mapper.ts
│   │   ├── events/         # essay-events.ts (reação a push e invalidação)
│   │   └── ui/             # EssayThemeListScreen.tsx, EssayPhotoScreen.tsx, EssayStatusCard.tsx
│   └── performance/        # Desempenho e evolução
├── core/
│   ├── api/                # Cliente HTTP, classificação de erro, renovação de token
│   ├── outbox/             # Fila local de comandos (expo-sqlite)
│   ├── storage/            # SecureStore e preferências
│   └── events/             # Registro de push e ouvintes
├── components/             # UI compartilhada (Button, StatusBadge, ...)
├── hooks/                  # Hooks compartilhados sem dependência de rede
└── constants/theme.ts      # Tokens visuais
```

Só nasce o que tem uso real: um contexto novo surge com um comando, uma consulta ou uma tela de verdade, e `theme.ts`, `components/` e `hooks/` nascem na primeira tela.

### 4.1 Regras de dependência (resumo do §10.3 da arquitetura)

| Camada | Pode importar | Não pode importar |
| --- | --- | --- |
| `src/app` | `features/*`, `core`, `components`, `hooks`, `constants` | — |
| `src/features/<contexto>` | `core`, `components`, `hooks`, `constants`, `contracts` | Outro contexto; `app` |
| `src/core` | `contracts` | `features`, `app`, `components` |
| `src/components` | `hooks`, `constants` | `features`, `core`, `app` |
| `src/hooks`, `src/constants` | `constants` | `features`, `core`, `app`, `components` |
| `contracts` | Apenas `contracts` | `src`, `backend` |

A regra mais fácil de quebrar sem perceber: **um contexto nunca importa outro**. Exemplo real deste projeto: a tela de redação precisa saber o plano e a cota (`GetEntitlements`), e o futuro contexto de conta também vai usar essa consulta. Cada contexto implementa a sua própria leitura (`essay/queries/use-essay-quota.query.ts`), mapeando a resposta para o modelo de tela que lhe interessa, e só o **tipo** da resposta fica em `contracts/queries`. Duplicar um hook de 15 linhas é mais barato do que acoplar dois contextos.

### 4.2 Convenções

- Pastas em kebab-case e um arquivo por responsabilidade. Sufixos por papel: `*.command.ts`, `*.query.ts`, `*.event.ts`, `*.mapper.ts`. Componentes React em PascalCase (`EssayPhotoScreen.tsx`).
- Arquivos específicos de plataforma ficam ao lado do nativo (`Button.web.tsx`).
- Tipos ficam junto do único consumidor; só vão para `contracts/` quando o app e o backend usam o mesmo tipo.
- Comandos e telas chamam o handler diretamente: não existe barramento genérico de comandos.
- Os aliases `@/` (para `src/`) e `@contracts/` (para `contracts/`) entram no primeiro uso (§5.1).

## 5. Configuração do projeto

### 5.1 `tsconfig.json` com aliases

Validado em 30/10/2026 numa cópia do projeto: com a configuração abaixo, `npx tsc --noEmit` passou e `npx expo export --platform android` gerou o bundle resolvendo `@/` e um `import type` de `@contracts/`. Não é preciso configurar Babel nem Metro (a SDK 57 lê `paths` do `tsconfig.json`).

```json
{
  "extends": "expo/tsconfig.base",
  "compilerOptions": {
    "strict": true,
    "paths": {
      "@/*": ["./src/*"],
      "@contracts/*": ["./contracts/*"]
    }
  },
  "exclude": ["backend"]
}
```

Não use `baseUrl`: o TypeScript 6 o marca como obsoleto. O `exclude` de `backend` entra quando `backend/package.json` existir. Todo import de `contracts/` no app é `import type`, porque o diretório contém apenas tipos.

### 5.2 Scripts de qualidade (P8)

O `package.json` não tem `lint` nem `typecheck`. Depois da aprovação:

```json
{
  "scripts": {
    "lint": "expo lint",
    "typecheck": "tsc --noEmit",
    "test": "jest"
  }
}
```

Até esses scripts existirem, a única verificação possível é manual (`npx tsc --noEmit` e `npx expo export --platform android`) e o relatório da tarefa deve dizer isso, sem afirmar que o lint passou.

### 5.3 Expo Router (proposta)

Se aprovado, a composição de `src/app/App.tsx` migra para rotas, e o §10.4 do documento de arquitetura precisa ser atualizado no mesmo PR. Passos (conferir a documentação do Expo Router da SDK 57 antes, pois não foram reverificados nesta data):

1. `npx expo install expo-router` e os pacotes que a documentação pedir (`react-native-safe-area-context`, `react-native-screens`, `expo-linking`, `expo-constants`).
2. `package.json`: `"main": "expo-router/entry"`; `index.ts` deixa de ser usado e é removido.
3. `app.json`: `"scheme": "aprovaai"` e o plugin `expo-router`. O esquema é necessário para abrir uma tela a partir de um push.
4. `src/app/_layout.tsx` recebe os providers (`QueryClientProvider`, tema) e `src/app/index.tsx` vira a primeira tela. A partir daí `src/app/` contém **somente rotas** finas que renderizam telas de `features/<contexto>/ui`.

### 5.4 Variáveis de ambiente

Variáveis `EXPO_PUBLIC_*` são embutidas no bundle e portanto **públicas**. Só entram nelas valores que podem ser vistos por qualquer pessoa: `EXPO_PUBLIC_API_URL` (URL da API, `https://api.<domínio>`), o identificador de cliente OAuth do Google e o DSN do Sentry. Nenhuma chave de IA, de banco ou de assinatura de token existe no app. Arquivos `.env` precisam estar no `.gitignore` antes do primeiro uso (hoje só `.env*.local` está coberto).

## 6. Comandos e outbox local

### 6.1 Ciclo de vida de um comando

```mermaid
stateDiagram-v2
  state "queued-locally" as queued_locally
  [*] --> queued_locally: usuário confirma a ação
  queued_locally --> sending: envio iniciado
  sending --> received: API respondeu 202
  sending --> queued_locally: erro de rede, 408, 429 ou 5xx (com atraso crescente)
  sending --> failed: 4xx permanente
  received --> processing: Worker em execução (consulta ou push)
  processing --> completed: evento de conclusão aplicado
  processing --> failed: evento de falha
  completed --> [*]
  failed --> [*]
```
<!-- caption: Figura 1 — Estados de um comando no app -->

O outbox é responsável apenas pelos estados até `received` (ou `failed` por rejeição). Os estados `processing` e `completed` vêm da consulta do recurso (por exemplo `GetEssay`), e a interface os combina com o estado do outbox em um único estado de tela (§6.5).

### 6.2 Tabela do outbox (SQLite)

Cada linha é um comando pendente. O `user_id` impede que um comando criado por um usuário seja enviado em nome de outro depois de uma troca de conta.

```sql
CREATE TABLE IF NOT EXISTS outbox (
  command_id      TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL,
  route           TEXT NOT NULL,     -- ex.: 'submit-essay'
  resource_id     TEXT,              -- id do recurso criado (ex.: essayId); não é dado pessoal
  body            TEXT,              -- JSON do envelope; nulo depois de 'received'
  state           TEXT NOT NULL,     -- queued-locally | sending | received | failed
  attempts        INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL,  -- epoch em milissegundos
  last_error_code TEXT,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS outbox_due ON outbox (user_id, state, next_attempt_at);
```

### 6.3 Regras do outbox

- **Gravar antes de enviar.** O comando é gravado no SQLite e só depois enviado. Se o app for encerrado entre as duas etapas, nada se perde.
- **Recuperação de queda.** Na inicialização, toda linha em `sending` volta para `queued-locally`. Isso é seguro porque o `commandId` é a chave de idempotência: um reenvio que já havia chegado ao servidor devolve o mesmo `202` sem repetir o efeito.
- **Ordem.** O envio é sequencial por ordem de `created_at`, em três filas: a da redação (`record-consent` e `submit-essay`), a do relato de problemas (`submit-feedback`, que passado o limite diário espera sem segurar o resto) e a dos demais comandos. Um erro reenviável para só a fila dele (evita reordenar, e um envio de foto indisponível não segura o resto); uma rejeição permanente marca só aquele comando como `failed` e segue para o próximo.
- **Atraso crescente.** `delay = min(2^attempts × 2 s, 5 min)` mais um sorteio de até 20% (jitter), para que muitos aparelhos não reenviem ao mesmo tempo. Se a resposta for `429` com `Retry-After`, vale o maior dos dois.
- **Gatilhos de envio.** Abertura do app, volta ao primeiro plano (`AppState`), volta da rede (`NetInfo`), logo após gravar um comando e um temporizador para o próximo `next_attempt_at`. Só uma rodada roda por vez.
- **Privacidade.** Depois de `received`, o campo `body` é apagado. Linhas `failed` mantêm o `body` até o usuário reenviar ou descartar, para que ele não perca o envio. O envio da redação guarda no `body` o comando e o caminho das fotos, nunca os bytes.
- **Troca de conta.** Só linhas do `user_id` atual são enviadas. O logout com comandos pendentes exige confirmação explícita e descarta os pendentes daquele usuário.
- **Limpeza.** Linhas `received` com mais de 7 dias são removidas (valor inicial a calibrar).

### 6.4 Exemplo: comando de envio de redação

O arquivo vive em `src/features/essay/commands/submit-essay.command.ts`. A função é o único ponto que a tela chama; ela não faz rede. As fotos entram no corpo guardado e saem antes de o comando ser enviado.

```ts
import * as Crypto from 'expo-crypto';
import { newCommand } from '@/core/outbox/commands';
import type { EssayDraft } from '@/core/outbox/essay-submission';
import { enqueueCommand } from '@/core/outbox/instance';

export async function submitEssay(userId: string, { themeId, photos }: { themeId: string; photos: string[] }) {
  const command = newCommand<EssayDraft>({ essayId: Crypto.randomUUID(), themeId, pageCount: photos.length, photos });
  await enqueueCommand({ userId, route: 'submit-essay', resourceId: command.payload.essayId, command });
  return { commandId: command.commandId, essayId: command.payload.essayId };
}
```

Quem envia é `src/core/outbox/essay-submission.ts`: para cada página, lê o tamanho do arquivo, pede `POST /v1/essay-uploads` e faz o POST multipart no armazenamento; só então envia o comando com `essayId`, `themeId` e `pageCount`. Repetir tudo é seguro, porque a página sobrescreve a anterior e o comando leva o mesmo `commandId`.

O núcleo do outbox (`src/core/outbox/outbox.ts`) expõe quatro operações. O esboço abaixo mostra o contrato, não a implementação final:

```ts
export type OutboxState = 'queued-locally' | 'sending' | 'received' | 'failed';

export async function enqueueCommand(input: {
  userId: string;
  route: string;
  command: { commandId: string };
}): Promise<void>; // grava e dispara flushOutbox()

export async function flushOutbox(userId: string): Promise<void>;
// 1. reseta 'sending' órfãos (apenas na primeira rodada após iniciar)
// 2. seleciona linhas vencidas em ordem de created_at
// 3. para cada uma: marca 'sending', faz POST, aplica a tabela de erros do §1.7

export function observeOutbox(commandId: string, listener: (s: OutboxState) => void): () => void;

export async function discardOutbox(commandId: string): Promise<void>;
```

### 6.5 Estado de tela de um comando

A tela mostra um único estado, derivado do outbox e da consulta:

| Estado | Origem | Texto sugerido | Ação |
| --- | --- | --- | --- |
| `queued-locally` | Outbox | Ainda não tentou: “Guardada neste aparelho. Aguardando o envio.”; sem rede: “Sem conexão no momento. Enviaremos assim que houver internet.”; serviço recusando: “O envio está indisponível no momento…” | Cancelar o envio |
| `sending` | Outbox | “Enviando…” (com indicador de carregamento) | Botão de envio desabilitado |
| `received` | Outbox (`202`) | “Redação recebida com sucesso!” | Mostrar que a correção está na fila |
| `processing` | Consulta (`processing` ou `404` transitório) | “Estamos corrigindo sua redação. Avisaremos quando terminar.” | Pode sair da tela |
| `completed` | Consulta (`completed`) | Mostrar a correção | — |
| `failed` | Outbox (rejeição) ou consulta (`failed`) | Mensagem do código de erro (§12.2) | Rever e reenviar as fotos guardadas, autorizar o uso de IA, fotografar de novo ou descartar |

Os textos são sugestões: o produto pode alterá-los, mas a confirmação “Redação recebida com sucesso!” só aparece **depois do `202`**, nunca no toque do botão. Todo estado é comunicado por texto, e mudanças são anunciadas por tecnologia assistiva (§11.3).

### 6.6 Reenvio depois de falha

- Rejeições `PREMIUM_REQUIRED`, `ESSAY_QUOTA_EXCEEDED`, `CONSENT_REQUIRED` e os limites de envio não gravaram nada no servidor: o envio continua no outbox como `failed`, com as fotos. Depois de resolver o motivo, o usuário reenvia com **novo `commandId`** e novo `essayId` (é uma nova intenção).
- `EssayCorrectionFailed` (a redação chegou, a correção falhou) já existe no servidor. Reenviar é fotografar de novo, com o mesmo tema: uma nova redação com novo `essayId`, e o servidor devolveu a cota da falha (§1.6).
- Nunca reutilize um `commandId` com payload diferente: o servidor responde `COMMAND_ID_CONFLICT`.

## 7. Consultas e consistência eventual

### 7.1 Cliente HTTP

`src/core/api` concentra a rede. A interface nunca chama `fetch` diretamente. O cliente:

- usa `EXPO_PUBLIC_API_URL`, sempre por HTTPS;
- injeta o token de acesso e renova uma vez em caso de `401` (§9.3);
- traduz a resposta no tipo `ApiError` (§1.7) e classifica o erro em **reenviável** (rede, `408`, `429`, `5xx`) ou **permanente** (demais `4xx`);
- define tempo limite por requisição (valor inicial de 15 s para comandos e consultas) com `AbortController`.

### 7.2 Estado de servidor com TanStack Query (P5)

Cada consulta é um hook em `features/<contexto>/queries`. A chave inclui o identificador do recurso; o mapeador converte o DTO de `contracts/queries` no modelo de tela.

```ts
import { useQuery } from '@tanstack/react-query';
import type { EssayView } from '@contracts/queries/get-essay.query';
import { apiGet } from '@/core/api/client';
import { nextPollInterval } from '@/core/events/poll-interval';

export function useEssay(essayId: string) {
  return useQuery({
    queryKey: ['essay', essayId],
    queryFn: () => apiGet<EssayView>(`/v1/essays/${essayId}`),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'completed' || status === 'failed'
        ? false
        : nextPollInterval(query.state.dataUpdateCount);
    },
  });
}
```

Integre a biblioteca ao ciclo de vida do React Native uma única vez, em `src/app` (ou `_layout.tsx`): `focusManager` ligado ao `AppState` e `onlineManager` ligado ao `NetInfo`, de modo que consultas pausem sem rede e revalidem ao voltar ao app.

### 7.3 `404` logo depois do `202`

Como a projeção é assíncrona, `GetEssay` pode devolver `404` nos primeiros instantes depois do `202`. Quando existe uma linha do outbox em `received` para aquele `essayId`, o app trata o `404` como “em processamento” e continua a consulta periódica; sem essa linha (por exemplo, a redação foi enviada de outro aparelho), `404` significa que o recurso não existe.

### 7.4 Tratamento de `asOf`

Toda resposta traz `asOf`. A interface mostra “Atualizado há X” em telas de estatística e, em recursos em processamento (redação, simulado), nunca apresenta um dado antigo como definitivo: enquanto o `status` não for `completed`, o texto é de processamento. Quando chega um evento relacionado (push), a consulta é invalidada (`invalidateQueries`) e o `asOf` novo substitui o antigo.

### 7.5 Regras de cache

- `GetEntitlements` é revalidada ao abrir a tela de redação e depois de qualquer rejeição `PREMIUM_REQUIRED` ou `ESSAY_QUOTA_EXCEEDED`, para que a interface nunca mostre “restam 2” com base em contagem antiga.
- Consultas de desempenho podem ficar “frescas” por alguns minutos (valor a calibrar com o produto) e são invalidadas por eventos de simulado e de resposta.
- O cache em memória não guarda texto de redação; o texto pendente fica só no outbox local.

## 8. Aviso de eventos: consulta periódica e push

A proposta P4 combina duas fontes, e o app funciona corretamente com apenas uma delas.

### 8.1 Consulta periódica com intervalo crescente

Enquanto o app está em primeiro plano e o recurso está em `received` ou `processing`, a consulta repete com intervalos crescentes: 3 s, 5 s, 8 s, 13 s, 20 s e depois 30 s (valores iniciais a calibrar). Após 5 minutos sem conclusão, a consulta pausa e a tela diz “Ainda estamos processando. Avisaremos quando terminar.” O app em segundo plano não consulta; quem avisa é o push.

```ts
// src/core/events/poll-interval.ts (implementado; `attempt` = consultas já concluídas)
const STEPS_MS = [3_000, 5_000, 8_000, 13_000, 20_000, 30_000];
const GIVE_UP_AFTER_MS = 5 * 60_000;

export function nextPollInterval(attempt: number): number | false {
  const last = STEPS_MS.length - 1;
  const stepsTaken = Math.min(attempt, STEPS_MS.length);
  const elapsed =
    STEPS_MS.slice(0, stepsTaken).reduce((total, step) => total + step, 0) +
    Math.max(0, attempt - STEPS_MS.length) * STEPS_MS[last];
  if (elapsed >= GIVE_UP_AFTER_MS) return false;
  return STEPS_MS[Math.min(attempt, last)];
}
```

O esboço original somava no máximo os seis primeiros degraus (79 s) e por isso nunca parava aos 5 minutos; a versão acima conta também as tentativas extras de 30 s. Além disso o contador usa `dataUpdateCount + errorUpdateCount`: durante o `404` transitório a consulta falha ou devolve `null`, e só contar atualizações com dado manteria o intervalo preso em 3 s.

### 8.2 Push do Expo

O push é só um aviso para o app consultar de novo. Dependências: `expo-notifications`, build de desenvolvimento e credenciais (Android: projeto Firebase para FCM; iOS: chave APNs gerenciada pelo EAS, usando a conta Apple que já existe). Detalhes de credenciais estão no guia de DevOps.

1. **Pedir permissão no contexto certo**, por exemplo depois do primeiro envio de redação (“Quer ser avisado quando a correção terminar?”), nunca na abertura do app. Se negada, o app segue só com consulta periódica.
2. **Registrar o token.** O app obtém o token do Expo e o envia à API pelo comando técnico `RegisterPushToken` (idempotente por token). Esse comando foi aprovado em 27/12/2026 e passa pelo mesmo outbox.
3. **Android:** criar o canal `essay` (importância padrão) antes de pedir o token.
4. **Receber:** em primeiro plano, o app não mostra banner duplicado se a tela do recurso estiver aberta; em qualquer caso invalida a consulta do `aggregateId`. Ao tocar na notificação, abre a tela do recurso pelo esquema `aprovaai://` (necessita Expo Router, §5.3, ou configuração equivalente de links).
5. **Conteúdo.** O push traz só `{ type, aggregateId, correlationId }` (§1.7). Texto de redação, nota e dado pessoal nunca viajam em push.
6. **Sair da conta** remove o token do aparelho junto ao servidor, para que o próximo usuário não receba avisos do anterior.

A documentação consultada do Expo não informa preço nem limites do serviço de push; confirmar antes de depender dele em volume (§1.8).

## 9. Autenticação no app

Proposta P1: login com Google e com Apple, sem senha. Os endpoints de autenticação são HTTP síncronos e **não** são comandos (devolvem tokens, não `202`). Se o produto preferir outro método, só o contrato `/v1/auth/*` muda; o restante do app não.

### 9.1 Fluxo

1. A tela de login oferece “Continuar com Google” (Android e iOS) e “Continuar com Apple” (iOS). Em iOS, oferecer login com Google exige oferecer também o da Apple, conforme as diretrizes da App Store (confirmar na diretriz vigente).
2. O SDK nativo devolve um `idToken` do provedor. O app o envia por `POST /v1/auth/login` com `{ provider, idToken }`.
3. A API valida o token do provedor, cria ou encontra o usuário e responde `{ accessToken, accessTokenExpiresAt, refreshToken }`.
4. O app guarda o `refreshToken` no `expo-secure-store` e o `accessToken` **só em memória**.

### 9.2 Armazenamento

- `refreshToken` em `expo-secure-store` com acessibilidade restrita ao aparelho e ao desbloqueio (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`).
- Nada de token em `AsyncStorage`, em SQLite, em log, em Sentry ou em parâmetro de URL.

### 9.3 Renovação

Ao receber `401`, o cliente faz **uma única** renovação compartilhada (as demais requisições aguardam a mesma promessa), grava o novo par de tokens e repete a requisição original uma vez. Se a renovação falhar, apaga os tokens e leva o usuário ao login; os comandos pendentes ficam no outbox, intactos, e só seguem quando o mesmo usuário voltar a entrar.

Quem entrou com a Apple pode retirar o acesso do app nos ajustes da conta Apple. O app trata o aviso `credentialRevokedNotification` e, como ele só chega com o app aberto, confere a situação com `getCredentialStateAsync` ao entrar e ao voltar ao primeiro plano (retirado ou não encontrado; no simulador a consulta falha e nada acontece). Nesse caso sai da conta, sem descartar o outbox, e a tela de entrada diz o que ficou guardado.

### 9.4 Exclusão de conta e LGPD

A tela de conta oferece sair e excluir a conta. A exclusão foi aprovada em 27/12/2026: `request-account-deletion` vai direto ao servidor, fora do outbox, e só com conexão; sem resposta, o app reenvia o mesmo comando. Depois do `202` ele descarta a fila do aluno, esquece a conta Google lembrada pelo SDK, apaga a sessão sem chamar o logout e volta à entrada. Para o caso de o `202` se perder, a sessão grava no `SecureStore`, depois de renovar e antes de enviar, que a exclusão foi pedida: um `409 ACCOUNT_DELETING` na renovação, ou um `401` com essa marca, é a conta excluída, e o app limpa o aparelho. Uma renovação aceita ou uma recusa definitiva tiram a marca. Quem entrou com a Apple refaz o login na confirmação, para o servidor poder revogar o acesso, e recebe a orientação de retirá-lo à mão. O login de uma conta ainda em exclusão responde `409`, e a tela mostra a mensagem do servidor. O termo de privacidade e o texto do consentimento da IA ainda dependem do produto.

## 10. Telas e fluxos por contexto

Antes de criar qualquer tela, leia o percurso afetado, os componentes reutilizáveis e `src/constants/theme.ts`. O conteúdo de cada tela vem do produto: **não use dados fictícios** para notas, correções, questões ou estatísticas.

### 10.1 Redação (`essay`)

| Passo | Comportamento |
| --- | --- |
| Entrada | Lê `GetEntitlements`. Plano `FREE`: mostra `PremiumGate`, com a oferta definida pelo produto. Plano `PREMIUM`: mostra “Restam N de 5 correções neste mês. Renova em dd/mm” (com `limit`, `used` e `resetsAt` do servidor; o app não fixa o número). |
| Cota zerada | Temas e propostas continuam visíveis; o botão de enviar fica desabilitado, com “Você usou as 5 correções deste mês. Renova em dd/mm.” como motivo acessível. |
| Tema | `GET /v1/essay-themes?exam=enem` (só o Enem tem correção) e `GET /v1/essay-themes/:themeId`, com instruções, textos de apoio, crédito e o endereço da prova oficial. |
| Aceite | Antes da primeira foto, `GET /v1/me/consents`. Sem aceite vigente, a tela explica o que é enviado e grava `record-consent`. O app só aceita a versão do texto que ele mostra. Em Configurações, o aluno vê a situação e revoga: as redações que ainda estão no aparelho são descartadas com as fotos (se o servidor recusar a revogação, ficam paradas), o servidor interrompe as que aguardam correção e novas ficam bloqueadas até outro aceite. |
| Foto | Até 4 páginas de até 8 MiB, em JPEG, com tirar outra e remover. |
| Envio | `submitEssay` grava no outbox, que envia as páginas e depois o comando. Estados do §6.5. A confirmação “Redação recebida com sucesso!” aparece só após o `202`. |
| Rejeição | As fotos são preservadas. `ESSAY_QUOTA_EXCEEDED` mostra quando renova; `CONSENT_REQUIRED` leva ao aceite; `503` deixa o envio na fila. |
| Acompanhamento | Lista das redações do usuário com o estado de cada uma (§6.5) e a data. |
| Resultado | Renderiza o `result` da consulta (`EssayResult`): nota total, quando a rubrica a define, os critérios (forte a partir de 80% do máximo, 160 de 200 no Enem), ponto forte e a melhorar, comentários com o trecho citado, a transcrição, o motivo da nota zero e os dois avisos (nota estimada por IA; a IA pode errar ao ler a letra). |

Casos de teste obrigatórios: FREE vê o gate e não vê temas; Premium com 0, 3 e 4 usos; sem aceite não há câmera; falha offline seguida de envio ao voltar a rede; duas rejeições seguidas; troca de conta com envio pendente.

### 10.2 Simulados (`mock-exams`)

| Passo | Comportamento |
| --- | --- |
| Lista | `GET /v1/exam-papers?exam=` (o vestibular do perfil é só o filtro inicial). Sem prova publicada, diz isso. Os resultados juntam `GET /v1/me/mock-exams` com o que ainda está no outbox. |
| Antes de começar | `GET /v1/exam-papers/{paperId}/questions`, sem gabarito. Se a prova tem inglês e espanhol, o aluno escolhe. Todas as imagens da língua escolhida são baixadas **antes** de o cronômetro começar (poucas por vez, repetindo `429` e `503`); se alguma falhar, não começa. `404` de uma imagem não impede: a tela mostra a descrição. |
| Durante | A prova e as respostas ficam em arquivos do aparelho (`core/storage/mock-attempt.ts`) e a tela funciona sem conexão. O tempo é contado a partir de `startedAt`, então continua correndo com o app fechado; passado o limite, avisa e não bloqueia. Um simulado em andamento por vez. |
| Fim | Confirma, com o número de questões em branco, e grava `complete-mock-exam` no outbox. Depois apaga a prova e as imagens. |
| Resultado | `GET /v1/mock-exams/{mockExamId}`: enquanto o envio está no aparelho ou o servidor corrige, a tela diz isso e consulta de novo (§8.1). Concluído, mostra acertos no total e por área, o tempo, as anuladas e as erradas ou em branco. Não há nota nem estimativa dela. |

A exclusão da conta apaga o simulado em andamento; sair da conta não apaga.

### 10.3 Questões e rotina (`questions`, `routine`)

O treino lê o acervo do aparelho (§18.8), que traz o gabarito, e mostra certo ou errado na hora, com a explicação quando houver; a resposta segue pelo outbox com a `answerKeyVersion` do acervo. O que o aluno já respondeu é pulado, e a revisão de erros é montada no aparelho (§18.9).

`AnswerQuestion` e `RecordRoutineProgress` são comandos rápidos, sem IA. A interface registra a ação localmente na hora (estado visual de “respondida”) e o servidor atualiza as estatísticas de forma assíncrona. As telas de estatística exibem o `asOf` e não prometem que a resposta recém-dada já está contabilizada.

### 10.4 Desempenho (`performance`)

Somente leitura (`GetPerformanceSummary`, `GetMockExamHistory`). A biblioteca de gráficos não está aprovada: comece com componentes próprios simples (barras com `View`) e proponha uma biblioteca separadamente se for necessário. Telas mostram estados de carregamento, vazio (“Você ainda não tem dados de desempenho”), erro e “Atualizado há X”.

## 11. Design, acessibilidade e estados de interface

### 11.1 Fontes de verdade

`docs/DESIGN.md` (identidade visual, ainda a definir), `docs/DesignIA_Regras.md` (checklist contra aparência genérica) e `src/constants/theme.ts` (tokens: cores, espaçamento, tipografia, raios). Reutilize os tokens e componentes existentes; não introduza biblioteca visual nem sistema de design novo sem aprovação. Uma interface limpa, legível e orientada à tarefa.

### 11.2 Estados obrigatórios de cada componente interativo

Normal, pressionado, em foco (visível na web), desabilitado, carregando, vazio e erro, quando aplicáveis. Um botão de envio, por exemplo, precisa dos estados de “enviando” (com indicador e sem duplo toque) e “desabilitado por cota” (com motivo em texto).

### 11.3 Acessibilidade

- **Rótulos e papéis:** `accessibilityRole`, `accessibilityLabel` e `accessibilityState` (`disabled`, `busy`) em todo controle; imagens decorativas escondidas do leitor de tela.
- **Texto, não só cor:** cada estado do §6.5 tem texto próprio; cor e ícone apenas reforçam.
- **Anúncios:** mudanças relevantes (“Redação recebida com sucesso!”, “Correção concluída”, falha) são anunciadas com `AccessibilityInfo.announceForAccessibility`, sem repetir o mesmo anúncio a cada consulta.
- **Alvo de toque:** no mínimo 44 pt no iOS e 48 dp no Android.
- **Contraste:** texto com razão de contraste de pelo menos 4,5:1 (WCAG AA) e 3:1 para texto grande e componentes de interface.
- **Texto ampliado:** o layout não quebra com o tamanho de fonte do sistema aumentado; não desligar `allowFontScaling`.
- **Movimento:** respeitar `AccessibilityInfo.isReduceMotionEnabled()`.
- **Foco visível na web** quando a web for usada; o script `web` existe no projeto, mas as plataformas do lançamento são Android e iOS (D12).

### 11.4 Verificação

Cada tela nova é conferida com leitor de tela (TalkBack no Android e VoiceOver no iOS) em aparelho real, e os resultados são registrados no relatório da tarefa. Plataformas que não puderam ser verificadas são declaradas, não omitidas.

## 12. Erros, offline e desempenho

### 12.1 Offline

Sem conexão, o app mostra o que está guardado no aparelho, esconde o que depende do servidor (§18.8) e aceita novos comandos no outbox. Uma faixa discreta e textual informa “Sem conexão. Suas ações serão enviadas quando houver internet.” Consultas do servidor pausam (`onlineManager`) e voltam sozinhas; as do aparelho usam `networkMode: 'always'`.

### 12.2 Mensagens por código de erro

Toda mensagem é compreensível e oferece uma ação de recuperação; **nunca** mostra identificadores, tokens, payloads nem texto do provedor de IA.

| Código | Mensagem sugerida | Ação |
| --- | --- | --- |
| `VALIDATION_FAILED` | “Não foi possível enviar. Confira o texto e tente de novo.” | Editar e reenviar |
| `UNAUTHENTICATED` | “Sua sessão terminou. Entre de novo para continuar.” | Ir ao login |
| `PREMIUM_REQUIRED` | “A correção de redação é um recurso Premium.” | Ver a oferta do Premium |
| `ESSAY_QUOTA_EXCEEDED` | “Você usou as 5 correções deste mês. Renova em dd/mm.” | Aguardar renovação |
| `COMMAND_ID_CONFLICT` | “Algo deu errado ao enviar. Tente novamente.” | Reenviar com novo identificador e registrar no Sentry |
| `RATE_LIMITED`, `SERVICE_UNAVAILABLE`, `INTERNAL_ERROR` | “Estamos com instabilidade. Vamos tentar de novo automaticamente.” | Automática, com atraso crescente |
| Falha de correção (`failed`) | “Não conseguimos corrigir sua redação. Você pode enviar de novo.” | Reenviar (§6.6) |

### 12.3 Desempenho

Listas longas com `FlatList` e `keyExtractor` estável; telas não renderizam além do que aparece; consultas usam `select` para reduzir re-renderizações; nada de trabalho pesado na thread de interface (a IA roda no servidor). Meça antes de otimizar e registre o aparelho usado.

## 13. Segurança e privacidade no app

- O app não contém segredos. Variáveis `EXPO_PUBLIC_*` são públicas (§5.4).
- Tokens somente no `expo-secure-store` e em memória (§9.2). Nunca em log, em evento do Sentry ou em URL.
- Tráfego somente HTTPS; não habilitar tráfego em texto claro no Android nem exceções do ATS no iOS.
- A foto e o texto da redação são dados pessoais: não aparecem em log, em evento do Sentry (configure `sendDefaultPii: false` e remova o corpo das requisições no `beforeSend`) nem em push. A autorização de envio da foto (`url` e `fields`) também não é registrada.
- Ao guardar um envio, o app copia as fotos do cache para a pasta de documentos (`essay-photos/<aluno>/<comando>`), e o SQLite guarda só o caminho delas. As cópias são apagadas quando o servidor responde `202`, quando o aluno descarta o envio (ou sai descartando), quando revoga o uso de IA e quando exclui a conta; antes disso, nada as remove. As originais da câmera são apagadas ao sair da tela da foto.
- Links profundos (`aprovaai://`) validam os parâmetros e abrem apenas telas permitidas.
- Declarar, nas lojas, o que o app coleta e que a foto da redação é enviada a um provedor de IA. A política de privacidade em URL pública é exigida pelas lojas e depende do produto (§17).
- Dependências novas só com aprovação; rodar `npm audit` e registrar o resultado ao adicionar pacotes.

## 14. Testes

Não existe executor de testes hoje. Com P7 aprovada (`jest-expo` e `@testing-library/react-native`), os testes cobrem:

| Alvo | O que verificar |
| --- | --- |
| Outbox | Gravar antes de enviar; recuperação de `sending` órfão; ordem FIFO por fila; atraso crescente com limite de 5 min; `429` com `Retry-After`; rejeição permanente não bloqueia a fila; apagamento do `body` após `received`; isolamento por `user_id` |
| Cliente HTTP | Classificação reenviável ou permanente de cada status do §1.7; renovação única de token com requisições concorrentes; tempo limite |
| Intervalo de consulta | Sequência 3, 5, 8, 13, 20 e 30 s e parada aos 5 min (temporizadores falsos) |
| Mapeadores | DTO para modelo de tela, incluindo `asOf` e estados `failed` |
| Telas de redação | FREE vê o gate; Premium com 0, 3 e 4 usos; botão desabilitado com motivo; mensagem após `202`; erro com texto preservado |
| Acessibilidade | Consultas por papel e rótulo (`getByRole`), estado `busy` e `disabled` |

Fronteiras novas (comando, consulta, evento, saída) são testadas em sucesso, entrada inválida, ausência e falha. Testes de contrato (app × API) ficam no guia do Back-End. Os testes manuais em aparelho real (Android e iOS) com leitor de tela são parte da definição de pronto de cada tela.

## 15. Build, publicação e atualização

### 15.1 Builds com EAS (plano gratuito)

O plano gratuito oferece 15 builds Android e 15 iOS por mês, em fila de baixa prioridade (§1.8). Estratégia para não esgotar a cota:

- **Um build de desenvolvimento** (`developmentClient`) por mudança nativa (nova dependência com código nativo, como Google Sign-In ou push). O código JavaScript do dia a dia roda nesse build, sem novo build.
- **Builds `preview`** (distribuição interna) só para validar candidatos a versão.
- **Builds `production`** só para enviar às lojas.
- Quando a cota apertar, builds locais (`eas build --local`) usam a máquina da equipe e não consomem a cota †.

`eas.json` inicial (nasce com o primeiro build; `eas-cli` atual é 27.2.0):

```json
{
  "cli": { "appVersionSource": "remote" },
  "build": {
    "development": { "developmentClient": true, "distribution": "internal" },
    "preview": { "distribution": "internal" },
    "production": { "autoIncrement": true }
  },
  "submit": { "production": {} }
}
```

### 15.2 Identidade do app e das lojas

`bundleIdentifier` (iOS) e `package` (Android) são **permanentes depois da primeira publicação**. O responsável pelo produto definiu `com.gwbrtechnologies.aprovaai` para os dois (27/12/2026), e o `app.json` já traz o valor, com `ios.usesAppleSignIn`. O `APPLE_CLIENT_ID` da API é esse mesmo identificador.

### 15.3 Publicação

As contas da Apple e do Google Play já existem (D12). Pontos a preparar, todos dependentes do produto: política de privacidade em URL pública; formulário de segurança de dados do Google Play e rótulos de privacidade da App Store (incluindo o envio do texto da redação ao provedor de IA); conta de teste para a revisão (o login é por Google e Apple, então o revisor precisa de uma conta Google ou Apple de teste); requisitos de teste fechado para contas novas do Google Play (verificar no console, pois dependem do tipo da conta). Use TestFlight e a trilha de teste interno do Google Play antes da produção.

### 15.4 Atualizações

Sem EAS Update, toda mudança segue por nova versão das lojas e não há custo. O EAS Update é opcional e gratuito até 1.000 usuários ativos por mês; acima disso exige plano pago (Starter, US$ 19 por mês, inclui 3.000). Se for adotado, só mudanças de JavaScript e de recursos podem sair por esse canal; qualquer mudança nativa exige build novo.

### 15.5 Monitoramento

`@sentry/react-native` no plano gratuito (5 mil erros por mês, 1 usuário, 30 dias) com `sendDefaultPii: false`. O DSN é público por natureza; não é segredo, mas não deve estar em código além da configuração.

## 16. Ordem de implementação e critérios de aceite

Os marcos `B#` e `D#` referem-se aos guias do Back-End e do DevOps. Cada marco só está concluído quando os critérios observáveis foram verificados e o relatório diz como.

| Marco | Escopo | Critério observável | Depende de |
| --- | --- | --- | --- |
| F0 | Preparação: aprovação de P5, P7 e P8; `.env` no `.gitignore`; aliases; scripts `lint` e `typecheck` | `npm run lint` e `npm run typecheck` passam no app atual; `npx expo export --platform android` gera o bundle | — |
| F1 | Fundação: `theme.ts`, providers, cliente HTTP, classificação de erro | Testes do cliente passam; a tela inicial renderiza em build de desenvolvimento | F0 |
| F2 | Autenticação (Google e Apple) | Login, renovação única de token e logout verificados em aparelho real com a API de desenvolvimento | B2, D3 |
| F3 | Outbox e comandos rápidos | Testes do outbox passam; um comando enviado offline chega ao voltar a rede, uma única vez | B3 |
| F4 | Consultas, `asOf` e consulta periódica | Intervalos e parada aos 5 min testados; telas de estatística mostram “Atualizado há X” | B3 |
| F5 | Redação ponta a ponta com Premium e cota | Casos do §10.1 passam; confirmação só após `202`; FREE vê o gate | B4 |
| F6 | Push | Aviso chega em Android e iOS reais com o app em segundo plano e invalida a consulta | B4, D7 |
| F7 | Simulados, rotina e desempenho | Fluxos do §10.2 a §10.4 verificados | B5 |
| F8 | Endurecimento: acessibilidade, offline, Sentry, builds de loja | Auditoria com TalkBack e VoiceOver registrada; build `production` instalado em aparelho real | D7 |

## 17. Checklist de entrega e pendências

### 17.1 Definição de pronto de uma tarefa de front-end

- Altera apenas os arquivos necessários e segue as regras de dependência do §4.1.
- Reutiliza tokens e componentes; tem os estados do §11.2 e passa nos itens do §11.3.
- Sem dados fictícios; sem segredo; sem log de token ou de texto de redação.
- `npm run lint` e `npm run typecheck` executados (quando existirem) com o resultado informado; testes novos executados; plataformas não verificadas declaradas.
- Documentos alinhados: `docs/ARQUITETURA.md`, `README.md` e este guia, e o PDF regenerado quando houve mudança de decisão.
- Commit no padrão `(tipo): Frase no passado`, sem mencionar ferramentas de assistência.

### 17.2 Pendências que bloqueiam trabalho

| Pendência | Quem decide | Bloqueia |
| --- | --- | --- |
| Aprovação de P1, P4, P5, P7 e P8 | Responsável pelo produto | F0 a F6 |
| Comando técnico `RegisterPushToken` | Responsável pelo produto | F6 |
| Identidade visual em `docs/DESIGN.md` | Produto e design | F1 em diante (telas) |
| Cliente OAuth do Google para iOS (`iosUrlScheme`) | Produto | Login com Google no build nativo |
| Campos de negócio dos comandos e limites de texto | Produto | F3, F5, F7 |
| Rubrica e formato do resultado da correção | Produto | Tela de resultado da redação |
| Fonte do plano Premium e oferta | Produto | `PremiumGate` real |
| Política de privacidade, consentimento e exclusão (LGPD) | Produto e jurídico | Publicação e conta |
| Biblioteca de gráficos | Aprovação | Gráficos em F7 |

## 18. Estado da implementação

Atualizado em 28/12/2026 (compra do Premium). Verificação: `npm run lint`, `npm run typecheck` e `npm test` passam; `npx expo export` gera os bundles de Android e iOS (o `app.json` declara só essas duas plataformas: a web não é alvo e `react-native-web` não é dependência). As telas foram conferidas em 393×852 num navegador, com sessão e rede simuladas numa cópia descartável. **Nada foi verificado em aparelho real** (login nativo, botão da Apple, câmera, SQLite, push e leitores de tela dependem de build de desenvolvimento).

### 18.1 Marcos

| Marco | Estado | Observações |
| --- | --- | --- |
| F0 | Feito | `.gitignore` cobre `.env`; aliases; scripts `lint`, `typecheck` e `test`; dependências de P5, P7 e P8 (sem Sentry, que é P9) |
| F1 | Feito | `theme.ts` (identidade em `docs/DESIGN.md`), componentes, cliente HTTP com classificação de erro e renovação única, Expo Router |
| F2 | Código feito, sem verificação | Sessão, refresh rotativo, login Google e Apple. A API de autenticação (B2) está pronta. No iOS, o `app.config.js` inclui o plugin do Google a partir de `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`; falta criar o cliente OAuth do iOS e conferir o login em aparelho |
| F3 | Feito | Outbox em SQLite com testes sobre SQL real (`node:sqlite`). Comandos: `SubmitEssay` (com o envio das páginas), `RecordConsent`, `AnswerQuestion`, `CompleteMockExam`, `UpdateStudyProfile`, `SaveStudySchedule`, `RecordRoutineProgress`, `RegisterPushToken` e `SubmitFeedback` |
| F4 | Feito para redação, questões, simulados e rotina | `GetEssay`, `GetEssayList` (paginada), `GetEssayThemeList`, `GetEssayTheme`, `GetConsents`, `GetEntitlements`, `GetStudyProfile`, `GetStudySchedule`, `GetFocusSummary`, `GetContentChanges`, `GetContentAsset`, `GetMockExamHistory` e `GetMockExamResult`; assuntos, questões e provas são lidos do acervo local (§18.8); intervalo crescente e parada aos 5 minutos na redação e no simulado. O desempenho lê `GetPerformanceSummary` e a revisão, `GetQuestionProgress` |
| F5 | Feito para o envio por foto; sem conferência em aparelho | Gate Premium, cota do servidor, escolha do tema, proposta, aceite do uso de IA, envio das páginas pelo outbox, estados do §6.5, rejeições, reenvio e o resultado da correção (nota, competências, ponto forte e a melhorar, comentários, transcrição e motivo da nota zero) |
| F6 | Código feito, sem verificação | Recebimento, validação do corpo, invalidação e abertura da tela por `aprovaai://`; o pedido de permissão aparece depois de um envio, o token vai pelo outbox e sai no logout. Sem o `projectId` do EAS o app não pede permissão nem registra. Os lembretes dos blocos e os avisos dos cronômetros são locais (§18.7) e não dependem do `projectId` |
| F7 | Parcial | Treino, simulados, desempenho e revisão de erros ligados, sem conferência em aparelho. XP e conquistas continuam sem regra (abaixo) |
| F8 | Não iniciado | Sem Sentry (P9 não aprovada), sem auditoria com TalkBack e VoiceOver, sem build de loja |

As telas do canvas foram trazidas para o app (tema único, cinco abas, rotas de foco). O que não tem backend nem conteúdo aprovado só existe em desenvolvimento: fila e revisão de conteúdo, resultado de redação, conquistas, compartilhar e assistentes. Conquistas e compartilhamento não têm entrada em nenhuma tela. A tela de planos compra e restaura pela loja quando as chaves do RevenueCat existem (§18.12); sem elas, mostra os preços decididos (R$ 39,99 por mês e R$ 407,90 por ano) com a assinatura desativada. Início, Redação e Perfil mostram só o que já funciona (o Início, com a sequência de dias da §18.15); Estudo e Simulados mostram o conteúdo publicado ou dizem que não há. Histórico de redações e de simulados, questionário, objetivo de nota, cronograma, tempos do Pomodoro e sessões de foco usam dados do servidor.

Os contratos e as rotas usados pelo histórico, perfil, cronograma, foco, registro do aparelho, temas, aceite e envio da foto vêm das branches do Back-End, que entram antes desta; como `SubmitEssay` perdeu o campo `text`, app e backend entram juntos. **Nenhuma chamada foi feita contra a API real**: os testes usam respostas simuladas no formato dos contratos.

Como o app salva: a tela grava o comando no outbox, espera até 4 segundos pela resposta e volta se ele foi recebido ou ficou na fila; a recusa definitiva tira o comando da fila e mostra o erro. Enquanto o servidor não confirma, a consulta mostra por cima o que está na fila. Como a projeção é assíncrona, perfil, cronograma e resumo de foco só são relidos depois de 30 segundos.

### 18.2 Mapa do código

| Caminho | Responsabilidade |
| --- | --- |
| `contracts/` | Tipos de comando, consulta, evento, erro (`api-error.ts`), envio da foto (`uploads/`), autenticação (`auth/auth.ts`) e aviso de push; mantidos pelo Back-End, o app só os importa (`import type`) |
| `src/core/api/` | `client.ts` (fetch com timeout, HTTPS, 401 com renovação única), `errors.ts`, `session.ts`, `http.ts` (instâncias), `upload.ts` (tamanho do arquivo e POST multipart da foto), `provider-sign-in.ts`, `query-client.ts` |
| `src/core/outbox/` | `outbox.ts` (fábrica com banco e envio injetados), `instance.ts` (instância com `expo-sqlite`), `triggers.ts` (abertura, `AppState` e `NetInfo`), `commands.ts` (criação do comando, espera da resposta e conteúdo pendente), `essay-submission.ts` (páginas antes do comando) |
| `src/core/events/` | `poll-interval.ts`, `push-notice.ts`, `push-listeners.ts` e `push-registration.ts` |
| `src/core/consent/` | Aceite do uso de IA: a redação o pede e a conta o mostra e revoga |
| `src/core/billing/` | `premium-offer.ts` (preços de referência e comparação do anual com o mensal), `store.ts` (o único arquivo que chama a biblioteca da loja), `store-config.ts` (chave pública de cada plataforma) e `subscription.ts` (pedido de atualização do plano e atalho para gerenciar a assinatura) |
| `src/core/study/` | Leitura e gravação do perfil de estudo, usadas por conta, desempenho e rotina. Fica em `core` para os três compartilharem o cache sem um contexto importar outro |
| `src/core/storage/` | `token-storage.ts` (refresh token no SecureStore), `essay-photos.ts` (fotos ainda não confirmadas), `mock-attempt.ts` (simulado em andamento) e `view-copy.ts` (última resposta do cronograma e do perfil, para abrir sem conexão) |
| `src/core/content/` | `assets.ts`: imagens de provas e temas, guardadas pelo `assetId`; `library.ts` (acervo em SQLite), `bundled.ts` (pacote que vem no app), `instance.ts` e `sync.ts` (diferenças) |
| `src/core/reminders/` | Avisos criados no aparelho: permissão e canal, lembretes semanais dos blocos e aviso de fim de fase |
| `src/features/essay/` | `commands/`, `queries/` (mapeador, estado de tela, chaves), `events/` e `ui/` |
| `src/features/feedback/` | Relato de problemas: o comando `submit-feedback` e a tela |
| `src/features/account/` | Login, perfil com plano e cota do servidor (sair com confirmação quando há envios pendentes), onboarding e planos |
| `src/features/home/`, `questions/`, `mock-exams/`, `routine/`, `performance/`, `assistant/` | Telas de cada contexto; um contexto não importa outro |
| `src/mocks/` | Dados de exemplo das telas sem backend, usados só em desenvolvimento. É uma camada nova, ainda fora da tabela do §10.3 da arquitetura: só `src/features/` importa, e ela só importa `src/constants/` |
| `src/app/` | Rotas finas, grupos por contexto e `_layout.tsx` com sessão, outbox, push e rotas protegidas |
| `src/components/`, `src/hooks/`, `src/constants/` | UI compartilhada, cronômetros, formatadores, tokens e o registro de rotas |

Diferenças em relação ao esboço do guia: o outbox é uma fábrica testável e os guias de importação usam `@/core/outbox/instance` (não `outbox`); a tabela ganhou a coluna `resource_id`, porque depois do `202` o `body` é apagado e o app perderia o `essayId`; a seleção do outbox é FIFO estrito dentro de cada fila (redação, geral, relatos e assinatura) (um comando que aguarda o atraso bloqueia os mais novos da mesma fila); um `401` depois da tentativa de renovação mantém o comando na fila, em vez de marcá-lo como `failed`.

### 18.3 Pendências que exigem decisão ou outra equipe

| Pendência | Quem resolve | Efeito |
| --- | --- | --- |
| Login por e-mail e senha (canvas) | Produto (decidido em 02/11/2026) | Mantido só Google e Apple (P1): evita banco remoto de credenciais, custo e criptografia. O canvas deve ser atualizado |
| Armazenamento real das fotos | Back-End e DevOps | Até existir, todo pedido de envio responde `503`: o envio fica na fila, com o aviso de indisponibilidade |
| Texto do aceite do uso de IA (versão `provisorio-1`) | Produto e jurídico | A tela mostra um texto marcado como provisório. O que acontece com o que já foi corrigido depois de uma revogação é decisão de retenção, em aberto |
| Limites de 4 páginas e 8 MiB, e o formato de `url` e `fields` | Produto e Back-End | O app repete os limites do servidor; o formato fica isolado em `core/api/upload.ts` |
| Chave da Apple no servidor | DevOps | A conta é excluída, mas o acesso pela Apple não é revogado sozinho: o app orienta o aluno a retirá-lo |
| Aprovação de P1 e P9 | Produto | Sem Sentry |
| Regras de desempenho e de revisão | Produto | Marcadas como proposta na spec: revisão em 1, 3 e 7 dias, matéria forte e fraca com 10 questões e treino pulando o já respondido |
| Regras de lembrete | Produto | O app faz a recomendação da equipe (desligados até o aluno ligar, um aviso por dia e horário). Aviso no minuto exato no Android exigiria a permissão de alarme exato, que não foi pedida |
| Regras de XP e conquistas | Produto | As telas de conquistas e compartilhamento ficam sem entrada até existirem regras |
| Publicação de provas e direito de uso | Produto e DevOps | O pacote vai dentro do app: só entra conteúdo com licença confirmada. Sem pacote, Estudo e Simulados ficam vazios até a primeira sincronização |
| Regras do modo offline e do acervo | Produto | Marcadas como proposta na spec: diferenças ao conectar, simulado começado continua sem rede, resultado do simulado só pelo servidor |
| Logo final | Design | O monograma usa a cursiva do sistema |
| Contas nas lojas e no RevenueCat: produtos, permissão `premium`, oferta padrão com os planos mensal e anual e as duas chaves públicas | DevOps e Produto | Sem as chaves, a assinatura fica desativada no app |
| Campo `subscription` em `GetEntitlements` e comando `refresh-entitlements` no servidor | Back-End | Sem o campo, o plano aparece sem a data de renovação nem o aviso de cobrança |
| Política de privacidade e LGPD | Produto e jurídico | A tela de planos ainda não tem os links de termos e privacidade |
| Clientes OAuth do Google (web e iOS), credenciais do Firebase e da Apple, `projectId` do EAS | Produto e DevOps | Sem `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, o login com Google não funciona no iPhone; o token de push depende do `projectId` |
| Arte final do ícone | Design e Produto | A abertura já usa a marca nova proposta; os ícones ainda usam o monograma provisório, até a escolha |
| `EXPO_PUBLIC_API_URL` de desenvolvimento | DevOps | Sem ela o cliente falha na primeira chamada |
| Biblioteca de gráficos; Gluestack citado no Design System | Aprovação | App usa `StyleSheet` e gráficos próprios |
| Variantes de cor `successText`, `warningText` e `errorText`; texto escuro no botão coral | Design | Necessárias para contraste AA (ver `docs/DESIGN.md`) |

### 18.4 Dependências adicionadas além das listadas no §3

`jest` e `@types/jest` (exigidos por `jest-expo`), `@react-native/jest-preset` na versão 0.86.3 (peer do `jest-expo`; a 0.88 é incompatível com o React Native 0.86) e `test-renderer` (peer do `@testing-library/react-native` 14). Todas são de desenvolvimento. `expo-doctor` aponta uma divergência de patch já existente no pacote `expo` (`57.0.24` instalado, `~57.0.31` esperado), que não foi alterada.

Para as telas do canvas entraram `lucide-react-native`, `react-native-svg` e `react-dom` (na mesma versão exata do `react`), com o lockfile gerado com `legacy-peer-deps`. Os ícones são importados um a um em `src/components/icons.ts`, para o bundle não levar a biblioteca inteira; o Jest aponta esses subcaminhos para o build CommonJS (`moduleNameMapper` no `package.json`).

Aprovadas em 27/12/2026: `expo-font`, `@expo-google-fonts/poppins`, `@expo-google-fonts/inter` (fontes, licença OFL) e `expo-speech` (leitura em voz alta com a voz do aparelho).

Aprovada em 28/12/2026: `react-native-purchases` 11.1.1 (SDK do RevenueCat, licença MIT), para comprar e restaurar o Premium. A série 12 exige o React Native 0.88, e o app está na 0.86. Só essa biblioteca foi aprovada; as telas prontas do `react-native-purchases-ui` não são usadas.

Aprovada em 28/12/2026: `expo-build-properties` 57.0.24 (plugin oficial do Expo, só de configuração), para ligar o ciclo de vida por cenas no iOS (§18.17).

### 18.5 Limitações conhecidas

- Se o app for encerrado durante a captura, a foto ainda não enviada pode ficar no cache da câmera até o sistema limpá-lo ou a conta ser excluída.
- A qualidade da foto é 0,9 (escolha técnica para manter o manuscrito legível). A leitura do tamanho e o envio multipart usam o `XMLHttpRequest` do React Native e **não foram conferidos em aparelho**.
- A captura não foi verificada em aparelho real (permissão, lanterna e orientação).

- As fotos escolhidas e ainda não enviadas só existem em memória; sair da tela as descarta.
- Na lista, cada redação que só existe no aparelho abre a própria consulta; as do histórico do servidor não.
- Um comando `submit-essay` descartado depois de o servidor já tê-lo aceito não cancela a correção.
- O som de troca de fase do Pomodoro não existe; a preferência é guardada no perfil, mas o ajuste só aparece em desenvolvimento.
- `breakSeconds` é a soma das pausas dentro do período de foco, e não a pausa que vem depois dele. Cada foco interrompido (pular, reiniciar ou sair da tela) é gravado com `completed: false`. Se o sistema encerrar o app no meio do foco, a sessão se perde.
- Uma sessão de foco recusada de forma definitiva não tem o que o aluno fazer: fica fora do aviso de envios pendentes e é apagada depois de 7 dias.
- O simulado em andamento e o download das imagens só foram testados com substitutos do sistema de arquivos. Trocar de aparelho ou reinstalar o app perde a prova em andamento.
- A leitura em voz alta e as fontes não foram conferidas em aparelho; no iPhone, a voz pode não tocar com o modo silencioso ligado. A opção “Reproduzir automaticamente ao abrir” da revisão de conteúdo (só em desenvolvimento) ainda não faz nada.
- Os testes de interface usam mocks de módulo para rede e outbox; o SQL do outbox é testado com `node:sqlite`, que não é o mesmo motor do `expo-sqlite`.

### 18.6 Envio da redação por foto

Decidido pelo produto: a foto é a única forma de envio (27/12/2026). O app segue a especificação de redação por foto e os contratos do Back-End.

1. **Tema.** Lista dos temas do Enem e, no tema, a proposta completa. Texto e descrição de imagem podem ser ouvidos.
2. **Aceite.** Antes da primeira foto, a tela explica o que é enviado, para quem, para quê e por quanto tempo fica.
3. **Foto.** Até 4 páginas, revisadas no aparelho. A tela pede para não escrever nome nem outro dado pessoal na folha, porque a foto vai para o provedor de IA.
4. **Envio.** O outbox envia cada página (`POST /v1/essay-uploads` e o POST no armazenamento) e depois o comando. Uma foto apagada do aparelho, ou um limite de envios atingido, encerra o envio com o motivo, sem repetir sozinho.
5. **Acompanhamento.** `IMAGE_UNREADABLE` e `NO_ESSAY_TEXT` pedem outra foto, com o mesmo tema. `CONSENT_REVOKED` (o aceite foi retirado antes do fim da correção) não é problema da foto: a tela explica, diz que a cota não foi gasta e leva à foto, que pede o aceite de novo.

Se o `202` se perder, a repetição encontra a recusa “redação já enviada” no pedido de página e envia o comando mesmo assim, que o servidor confirma pelo `commandId`.

### 18.7 Lembretes e avisos locais

Nada passa pelo servidor nem pelo push. Os dois avisos começam desligados e a permissão do aparelho só é pedida quando o aluno liga um deles.

| Aviso | Onde fica a escolha | Quando é agendado |
| --- | --- | --- |
| Blocos do cronograma | `dailyReminderEnabled` do perfil de estudo (segue a conta) | Um aviso semanal por dia e horário, com os nomes dos blocos. O app refaz a lista quando o perfil, o cronograma ou a permissão mudam, até 60 avisos |
| Fim de fase (Pomodoro, 52/17 e pausa do Flowtime) | No aparelho, por aluno (`SecureStore`) | Ao iniciar ou retomar a fase; cancelado ao pausar, pular, reiniciar ou sair da tela antes da hora |

Sair da conta cancela tudo o que estava agendado; excluir a conta também apaga a escolha do aparelho. Limitações, nenhuma conferida em aparelho real:

- No Android, sem a permissão de alarme exato, o aviso pode atrasar alguns minutos.
- Um cronograma alterado em outro aparelho só vale neste quando o app é aberto com conexão.
- Com o app aberto, o aviso local aparece como banner do sistema; o aviso de redação do servidor continua sem banner.

### 18.8 Questões no app e modo offline

Segue `docs/specs/questoes-no-app-e-offline.md`. O texto das questões, o gabarito, os assuntos e as provas ficam no aparelho; só as imagens vêm pela API.

- **Pacote.** `assets/content/pack.json` e `revision.json` são criados na instalação (`infra/pacote/preparar.mjs`) e ficam fora do repositório; sem o acervo, vêm vazios. O app importa o pacote para `content.db` quando a revisão dele é maior que a local, e só então lê o arquivo grande.
- **Diferenças.** `GET /v1/content/changes` ao entrar e na volta da conexão, no máximo uma vez por hora. Cada página é uma transação, e a revisão só é gravada com a última. Com `reset`, as páginas vão para tabelas à parte e o acervo é trocado de uma vez, na última.
- **Leitura.** O treino carrega só os identificadores e a questão aberta. O gabarito não vai para a prova em andamento.
- **Sem conexão.** Questão ou prova com `requiresConnection` não aparece. Um simulado começado continua, com as imagens já baixadas. O cronograma e o perfil vêm da última resposta guardada.

As figuras são recortes da prova em 200 DPI e aparecem a 1,75 pixel por ponto, até a largura da tela; sem esse limite, uma fração de 27 pixels ocuparia a tela inteira. O crédito de cada prova vem com a licença dela (`src/constants/content-license.ts`).

Limitações, nenhuma conferida em aparelho real:

- A primeira abertura depois de instalar importa o pacote inteiro. O pacote do Enem de 2022 a 2026 (925 questões, 1,8 MB) levou menos de 100 ms num computador, com o SQLite do Node; em aparelho o tempo não foi medido.
- Todas as provas do Enem têm alguma imagem, então nenhum simulado dele começa sem conexão.
- Um pacote grande fica no bundle do app mesmo depois de importado.
- O progresso por questão (revisão de erros e “ainda não respondidas”) está no §18.9.

### 18.9 Desempenho e revisão de erros

Segue `docs/specs/desempenho-e-revisao.md`.

- **Progresso.** `GET /v1/me/question-progress`, em páginas, ao abrir o Estudo ou a revisão; a cópia fica no aparelho. Cada resposta do treino também é gravada no aparelho e, por questão, vale a mais nova.
- **Fila.** Montada no aparelho: vencidas até hoje em `America/Sao_Paulo`, sem as retiradas e anuladas. O respondido depois do que o servidor sabe sai da fila do dia.
- **Treino.** Pula o que já foi respondido e oferece ver todas de novo. Só o que está no aparelho é lido, para começar sem esperar a rede.
- **Desempenho.** Calculado no servidor; sem conexão, a tela só leva à revisão.

Limitações: num aparelho novo, o treino só pula o já respondido depois que o progresso for baixado uma vez, pelo Estudo ou pela revisão; a resposta de um simulado só entra na fila depois que o servidor o corrigir.

### 18.10 Acessibilidade

Revisão de todas as telas publicadas pelas regras do §11.3. O layout foi conferido num navegador em 393×852 com o texto em dobro, e o que se sobrepunha ou era cortado foi corrigido (`docs/DESIGN.md`, §8). Alvos de toque, rótulos e contraste dos tokens estavam dentro das regras; o app não tem animação própria.

Não conferido: TalkBack, VoiceOver, os tamanhos de acessibilidade do iOS acima de 200% e o “reduzir movimento” em aparelho. A verificação do §11.4 continua pendente.

### 18.11 Relato de problemas

O aluno relata um problema numa questão (treino, revisão e cada questão errada ou em branco do resultado do simulado) ou manda um comentário por Configurações. Durante o simulado não há botão. A tela pede o motivo (gabarito, texto, imagem, matéria ou assunto, outro) e um texto de até 500 caracteres, obrigatório em “outro”; o relato sem questão é sempre “outro”.

Vão junto a questão com a versão do gabarito e a alternativa marcada, a tela de origem, a revisão do acervo no aparelho, a versão do app e o sistema. Nada identifica o aluno além da conta. O envio passa pelo outbox, então funciona sem conexão; “Recebemos” só aparece depois do `202`. O limite de 20 por dia é do servidor: acima dele o relato espera na fila própria.

Não conferido contra o servidor real nem em aparelho.

### 18.12 Assinatura do Premium

Segue a especificação de assinatura. A loja faz a cobrança, o RevenueCat avisa o servidor, e **só o servidor diz quem é Premium**: a resposta da loja, sozinha, não libera nada.

- **Identificação.** A biblioteca recebe o id da conta do app, nunca nome nem e-mail, e é ligada na entrada para concluir uma compra interrompida. A troca de conta acontece antes de qualquer operação, e a exclusão da conta tira o id da biblioteca neste aparelho, para o cliente apagado não ser recriado.
- **Preços.** Vêm da oferta atual do RevenueCat, como a loja os escreve. Sem a chave da plataforma, a tela mostra os preços de referência e não vende.
- **Compra e restauração.** Depois delas, o app envia `POST /v1/commands/refresh-entitlements` pelo outbox, numa fila própria e sem aviso de pendência, e consulta o plano a cada 3 segundos. Passado um minuto, diz que a compra foi registrada e que a liberação continua em segundo plano.
- **Recusas.** Desistência não mostra erro. Pagamento pendente, assinatura presa a outra conta do app, assinatura que a conta da loja já tem e falha da loja têm texto próprio.
- **Gerenciar.** Cancelar e trocar de plano é na loja, pelo botão “Gerenciar assinatura” (planos, Configurações e exclusão de conta). Excluir a conta não cancela a cobrança, e a tela diz isso.
- **Sem conexão.** Não há compra nem restauração.
- **Android.** O plugin `infra/expo/launch-mode` deixa a atividade principal em `singleTop`, porque o padrão do Expo cancela a compra quando o aluno vai ao app do banco e volta.

Limitações: nenhuma compra, restauração ou cancelamento foi feito numa loja real nem num aparelho. No Expo Go, a biblioteca só simula. Falta conferir em aparelho que o `singleTop` não atrapalha o link `aprovaai://` nem o toque na notificação.

### 18.13 Entrada de teste no ambiente local

Para abrir o app completo num computador, com o servidor local de `infra/dev`. O ambiente define as variáveis e roda o build.

- **Login.** Com `__DEV__` e `EXPO_PUBLIC_DEV_LOGIN_URL` apontando para a própria máquina, a tela de login ganha “Entrar como aluno de teste”. O app pede o token ao emissor e usa o login de sempre; o servidor local confere o token.
- **HTTP.** Só em desenvolvimento, e só para `localhost`, `127.0.0.1` e `10.0.2.2`, a API e a URL de envio das fotos aceitam HTTP. No build publicado, só HTTPS.
- **Build.** O app tem módulos nativos e não roda no Expo Go: é preciso `npx expo run:ios` (ou `run:android`, com as portas redirecionadas pelo `adb reverse`). Os scripts `npm run ios` e `npm run android` fazem o mesmo; o build cria as pastas `ios/` e `android/`, que ficam fora do repositório.

### 18.14 Primeiro acesso, login no iOS e ícones

- **Questionário.** Depois de entrar, a conta sem vestibular escolhido vai para o questionário uma vez por aparelho; dá para voltar sem responder. Sem conexão na primeira entrada, não abre.
- **Google no iOS.** Sem o `GoogleService-Info.plist`, a biblioteca precisa do cliente do iOS e do esquema de retorno, que é o mesmo id ao contrário. Os dois saem de `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, lida no build.
- **Ícones.** Gerados do monograma, com o “A” na Dancing Script (licença OFL), a cursiva do Android. São arquivos em `assets/`; a fonte não entrou no app.

### 18.15 Sequência de dias

`core/study/streak.ts` lê `GET /v1/me/study-streak`, guarda a resposta no aparelho e soma a ela o que o servidor ainda não sabia, pela mesma regra: dia de estudo é o de 5 questões diferentes respondidas, 15 minutos de foco (`constants/study-day.ts`), um simulado corrigido ou uma redação enviada, no fuso de São Paulo. O foco conta no dia em que a sessão terminou. Entram as respostas dadas depois da leitura e os comandos ainda na fila; o simulado só conta quando o servidor o corrige. Uma questão refeita no mesmo dia, depois da última cópia, pode contar duas vezes até a próxima leitura com conexão. O Início relê a sequência sempre que volta a ficar em foco.

### 18.16 Ensaio do build nativo

Feito em Linux, numa cópia limpa, em 28/12/2026. Xcode, simulador, aparelho e `assembleDebug` ficaram de fora (o SDK do Android não pôde ser baixado).

- **Instalação.** Use `npm ci --legacy-peer-deps`: o lockfile é gerado assim, e sem a opção o `npm ci` recusa. CI, EAS e o workflow de build já a passam; o `README.md` ainda não diz.
- **Prebuild.** `npx expo prebuild --clean` passa para iOS e Android, com o identificador `com.gwbrtechnologies.aprovaai`, iOS mínimo 16.4 e só a câmera com texto de permissão próprio.
- **iPhone físico.** O app declara push e Entrar com a Apple, que a Apple não libera para conta gratuita (regra da Apple, não conferida aqui).
- **Simulador.** Com o direito de Entrar com a Apple, o `expo run:ios` exige certificado de desenvolvimento até no simulador. Com `EXPO_PUBLIC_DEV_LOGIN_URL` apontando para a própria máquina, o `app.config.js` tira esse direito. A build normal o mantém e precisa do certificado no Mac.
- **Android no tema escuro.** O `userInterfaceStyle` pede `expo-system-ui`, não aprovada; sem ela, janelas do sistema podem aparecer escuras.
- **iPad.** O `app.json` declara suporte a tablet e o layout só foi validado em 393×852.

### 18.17 Xcode 27

O app compilado com o Xcode 27 só abre direito no iOS 27 com o ciclo de vida por cenas ([expo/fyi](https://github.com/expo/fyi/blob/main/ios-scene-lifecycle.md)). O `app.json` liga `ios.enableSceneSupport`, e o `app.config.js` desliga quando o `xcodebuild` da máquina é anterior ao 27.

- **Xcode 26.** O projeto iOS continua como antes: a única diferença no que o prebuild gera são três chaves do `Podfile.properties.json` com o valor que já era o padrão.
- **Troca de Xcode.** A pasta `ios/` gerada com um não serve para o outro: refaça com `npx expo prebuild --clean`.
- **Conferido em Linux**, com um `xcodebuild` falso: o projeto gerado nos dois casos e o Android sem diferença. **Só um Mac confirma** a compilação, a abertura no iOS 27 e os links e avisos sob cenas.
- **Xcode 27.2.** O `npx expo run:ios` pode parar em "Device Hub or Simulator is installed but is identified as 'com.apple.dt.Xcode'" ([expo/expo#52721](https://github.com/expo/expo/issues/52721)). O `@expo/cli` 57.0.35, o mais novo do SDK 57 em 28/12/2026, ainda tem o mesmo código. O Expo não foi atualizado por isso.

### 18.18 Abertura e nome no aparelho

- **Biblioteca.** `expo-splash-screen` 57.0.9, aprovada em 28/12/2026. Essa versão usa o `@expo/config-plugins` que já estava no lockfile; correções mais novas do SDK 57 trocariam essa dependência.
- **Nome.** O aparelho mostra “Aprova.AI”, e o projeto iOS gerado passa a ser `ios/AprovaAI`. Quem já tinha as pastas `ios/` ou `android/` refaz com `--refazer-nativo` ou `npx expo prebuild --clean`.
- **Conferido em Linux**, com o prebuild dos dois sistemas: o nome, o identificador sem mudança, a tela `SplashScreen` no iOS e a cor e a imagem no Android. **Só um aparelho confirma** como a abertura aparece.

