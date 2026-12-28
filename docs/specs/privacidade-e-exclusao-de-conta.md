# Especificação: privacidade, consentimento e exclusão de conta

**Estado:** aprovada em parte, em 27/12/2026: o consentimento antes da primeira foto (§3) e a exclusão de conta pela opção A (§4.1 e §4.2), com os backups expirando em cerca de três meses. O resto continua como proposta, inclusive a revogação com redação na fila (§3.1).
**Data:** 27/12/2026.
**Documentos relacionados:** [redação por foto](redacao-por-foto.md), [correção de redação](correcao-redacao.md) e [questões e simulados](questoes-e-simulados.md).

> Este documento **não é uma política de privacidade, não é parecer jurídico e não afirma conformidade com nenhuma lei**. Ele lista o que o sistema guarda, apresenta opções técnicas e reúne perguntas.

## 1. Inventário

### 1.1 No servidor

Inclui o que já está implementado e à espera de merge. E-mail e nome **não** são guardados.

| Onde | Dados | Pessoal? | Retenção hoje |
| --- | --- | --- | --- |
| `write.users` | Provedor de login, identificador do usuário no provedor, data | Sim | Indefinida |
| `write.refresh_tokens` | Hash do token, família, validade | Sim | Indefinida, mesmo expirado |
| `write.entitlements`, `write.essay_quota` | Plano, validade, usos por mês | Sim | Indefinida |
| `write.command_log` | Tipo do comando, hash do conteúdo, resposta | Sim | Indefinida |
| `write.essays`, `read.essay_view` | Texto da redação (com a foto, a transcrição), resultado, datas | Sim, e o texto pode conter qualquer coisa que o aluno escreveu | Indefinida |
| `write.ai_usage` | Redação, modelo, tokens, custo | Ligado ao aluno pela redação | Indefinida |
| `write.question_answers`, `write.mock_exams`, `read.mock_exam_view`, `read.performance_summary` | Respostas e resultados | Sim | Indefinida |
| Progresso por questão (projeção proposta) | Última resposta, erros e datas de revisão | Sim | Até a exclusão da conta |
| `write.study_profiles`, `read.study_profile_view` | Vestibular, prazo, rotina, área mais difícil, metas, preferências | Sim | Indefinida |
| `write.study_schedules`, blocos e `read.study_schedule_view` | Dias, horários e **título livre** dos blocos | Sim | Indefinida |
| `write.focus_sessions`, `write.routine_progress`, `read.focus_daily` | Horários e duração do estudo | Sim | Indefinida |
| `write.feedback` (proposto) | Relato, texto livre e versão do app | Sim, e o texto pode conter qualquer coisa | 12 meses ([relato](feedback.md)) |
| `write.push_tokens` | Token de aviso do aparelho | Sim | Até o logout ou o token ficar inválido |
| `write.outbox`, `write.processed_events`, filas no Redis | Identificadores; sem texto de redação | Pseudônimo | Outbox publicado: 7 dias. Eventos processados: indefinida. No Redis, conforme a fila |
| Logs e métricas | Identificadores técnicos; texto e tokens são omitidos | Pseudônimo | `[PRECISA ESCLARECER: retenção no coletor externo]` |
| Backups do banco | **Tudo acima**, cifrado | Sim | 7 diários, 4 semanais e 3 mensais: cerca de três meses |

### 1.2 No aparelho

| Dado | Onde | Sai quando |
| --- | --- | --- |
| Token de renovação | Armazenamento seguro | Logout |
| Comandos pendentes (e o texto, hoje) | SQLite | O corpo é apagado após o `202` |
| Fotos da redação | Arquivos do app | Após o envio confirmado |
| Respostas e cópias de progresso, cronograma e perfil (propostos) | SQLite | Exclusão de conta ([questões no app](questoes-no-app-e-offline.md) §5) |

### 1.3 Com terceiros

| Terceiro | O que recebe | O que foi conferido |
| --- | --- | --- |
| OpenAI | Foto ou texto da redação e o tema, sem identificador | Segundo a [documentação](https://developers.openai.com/api/docs/guides/your-data) (27/12/2026), dados da API não treinam modelos por padrão; registros de monitoramento de abuso ficam até 30 dias; imagens passam por verificação de abuso infantil. O código já pede `store: false`. |
| Armazenamento de objetos (proposto) | Fotos da redação | Ver a especificação de foto. |
| Expo (push) | Token do aparelho e o aviso, só com identificadores | Envio ainda não testado. |
| Google e Apple | O próprio login | Os provedores entregam um token de identidade; o backend guarda só o identificador. |
| Coletor de métricas e logs | Identificadores técnicos | Ver o guia de DevOps. |
| Intermediário de assinaturas (proposto) | Identificador da conta e histórico de compras | Ver [`assinatura-premium.md`](assinatura-premium.md) §8. |

Vários desses serviços ficam fora do Brasil. A transferência internacional tem regras próprias ([LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm), art. 33). `[PRECISA ESCLARECER: mecanismo de transferência, com o jurídico]`

## 2. Exigências externas que afetam o desenho

| Fonte | O que pede | Efeito |
| --- | --- | --- |
| [App Store, 5.1.1(v)](https://developer.apple.com/app-store/review/guidelines/) | App que cria conta precisa oferecer a exclusão dentro do app. | Bloqueia a publicação sem ela. |
| [App Store, 5.1.1(i) e 5.1.2(i)](https://developer.apple.com/app-store/review/guidelines/) | Política de privacidade acessível no app; informar o envio de dado pessoal a terceiros, **inclusive IA**, e obter permissão explícita antes. | Consentimento antes do primeiro envio. |
| [Apple, exclusão de conta](https://developer.apple.com/support/offering-account-deletion-in-your-app/) | Revogar o token do "Iniciar sessão com a Apple"; avisar sobre assinatura ativa. | Ver §4.3. |
| [Google Play](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) | Exclusão pelo app **e** por uma página na web; apagar os dados associados; declarar o que for retido. | Página pública de exclusão. |
| [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm), arts. 14, 16 e 18 | Regras para crianças e adolescentes; eliminação ao fim do tratamento, com exceções; direitos de acesso, correção, eliminação e revogação. | Base legal, prazos e atendimento. |
| [Lei 15.211/2025 (ECA Digital)](https://www.gov.br/anpd/pt-br/assuntos/noticias/eca-digital-completa-um-ano-e-e-marco-na-protecao-de-criancas-e-adolescentes-na-internet), em vigor desde 17/03/2026 | Obrigações para produtos de acesso provável por menores, como aferição de idade, configuração protetiva por padrão e proibição de publicidade por perfil. Os critérios estão no [guia da ANPD](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-fornecedores-de-produtos-ou-servicos-de-tecnologia-da-informacao.pdf/@@display-file/file). | Um app para vestibulandos tem usuários menores. Afeta cadastro e os anúncios previstos no plano gratuito. |

`[PRECISA ESCLARECER: com o jurídico, se a lei se aplica e o que exige; a idade mínima; e o consentimento de responsável]`

## 3. Consentimento para a correção por IA (SDD)

**Aprovado em 27/12/2026.**

- Antes do primeiro envio, uma tela diz o que é enviado (foto da folha), para quem (o provedor de IA, fora do Brasil), para quê e por quanto tempo fica, com aceite explícito e separado dos termos.
- O servidor registra `userId`, finalidade, versão do texto, data do aceite e da revogação.
- Sem aceite vigente da versão atual, o pedido de envio de página e o `SubmitEssay` são recusados com `403` e `CONSENT_REQUIRED`, de modo que nenhuma foto sai do aparelho antes do aceite.
- Revogar impede novos envios. O que acontece com o que já foi corrigido é decisão de retenção.
- A tela orienta a não escrever nome nem outro dado de identificação na folha.

| Contrato | Rota | Observação |
| --- | --- | --- |
| `RecordConsent` | `POST /v1/commands/record-consent` | `{ purpose: 'essay_ai', version, granted }`. Grava sem publicar evento. |
| `GetConsents` | `GET /v1/me/consents` | Lê o write store, porque o dado precisa ser exato; é uma nova exceção à regra de leitura. |

Os textos da tela são do produto e do jurídico, e não estão aqui.

### 3.1 Revogação com redação na fila (proposta)

**Ainda não aprovada.** Sem esta regra, quem revoga depois do `202` ainda tem a redação enviada à IA.

- Antes de **cada** chamada à IA, inclusive em novas tentativas, o Worker confere no write store se o consentimento foi revogado.
- Se foi, ele encerra sem chamar a IA: grava a falha `CONSENT_REVOKED`, devolve a cota na mesma transação, apaga as fotos e a transcrição que já existir e publica `EssayCorrectionFailed`. Não vai para a `dead-letter`.
- Vale o estado no momento da chamada: se o aluno autorizou de novo antes dela, a correção segue. Uma versão nova do texto, sozinha, não cancela um envio já aceito.
- Uma chamada que já está em andamento não é cancelada. Se for a transcrição, a correção não é chamada e o texto é apagado. Se for a correção, o resultado é gravado.
- Se a transcrição já existe e tem até 7 linhas, a redação termina como `TOO_SHORT` mesmo com a revogação, porque nenhuma chamada nova é feita. A transcrição permanece, como em qualquer redação concluída.
- A devolução **conta** no teto de 10 envios com falha por mês, como qualquer falha permanente. Assim há uma regra só, e revogar depois da transcrição não gera custo sem limite.

## 4. Exclusão de conta (SDD)

### 4.1 Opções

| Opção | Como funciona | Prós e contras |
| --- | --- | --- |
| **A. Apagar (recomendada)** | Remove os dados do aluno e desfaz o vínculo com o login. | Mais simples de explicar; perde o histórico de custo por aluno. |
| B. Anonimizar | Apaga o vínculo e o texto, mantendo números. | Exige garantir que o que sobra não identifica ninguém. |
| C. Desativar | Bloqueia a conta sem apagar. | **Não atende** ao que as lojas pedem. |

### 4.2 Fluxo (opção A)

**Aprovado em 27/12/2026.** Nem tudo some na hora: o registro mínimo do passo 5 e os custos sem vínculo do passo 4 permanecem, e os backups só expiram depois.

| Contrato | Rota | Observação |
| --- | --- | --- |
| `RequestAccountDeletion` | `POST /v1/commands/request-account-deletion` | Só `appleAuthorizationCode`, opcional (§4.3). A chave de idempotência é a própria conta: o reenvio devolve `202` mesmo depois da exclusão. |

1. O aluno pede a exclusão no app e confirma. Se houver assinatura, é avisado de que a cobrança continua na loja até ser cancelada.
2. `RequestAccountDeletion` responde `202`. Na mesma transação, revoga as sessões e remove os tokens de aviso, e grava `AccountDeletionRequested`.
3. Um Worker, na fila nova `account-deletion`, revoga o acesso no provedor de login, apaga as imagens e, numa única transação, os dados em `write` e `read` e o registro do usuário. Depois publica `AccountDeleted`.
4. Custos de IA são mantidos sem vínculo com a redação.
5. Fica um registro mínimo (hash do identificador e data) para **reaplicar a exclusão se um backup for restaurado**.

Trabalhos em andamento de uma conta excluída terminam sem gravar: o Worker não encontra o registro. O custo de uma chamada à IA já feita é gravado sem vínculo. O passo 3 é idempotente e retomável, e uma falha na revogação não segura o apagamento.

#### Como foi implementado (aguarda o merge)

| Ponto | Comportamento |
| --- | --- |
| Durante a exclusão | Comandos e envio de fotos respondem `401`. Login e renovação respondem `409` com `ACCOUNT_DELETING`. As consultas ainda respondem até o token de acesso vencer, em até 15 minutos. |
| `AccountDeleted` | Vai para a fila `projections`, que apaga de novo uma projeção regravada por tarefa atrasada. |
| Banco | Os Workers continuam sem `DELETE` em `write`: executam uma função que só apaga conta em exclusão. Tabela nova com dado do aluno precisa entrar nela. |
| O que sobra | Custos de IA sem vínculo; SHA-256 do identificador interno e as datas; os dois eventos da exclusão no outbox por 7 dias. |

Ainda falta:

- **Agendar a cópia dos registros de exclusão para fora do banco.** O comando existe, mas ninguém o roda. Sem a cópia, restaurar um backup pode trazer de volta uma conta excluída; o log do Worker é a única outra fonte.
- Definir por quanto tempo o registro mínimo é mantido. Os backups expiram em cerca de três meses.
- A regra de ciclo de vida das fotos cobre o que for enviado nos 10 minutos seguintes ao pedido, com autorização emitida antes dele.

Os backups guardam os dados até expirarem, em cerca de três meses. Isso precisa ser informado ao aluno.

### 4.3 Revogação na Apple

O backend guarda hoje só o identificador do usuário, sem token da Apple. Para revogar, o app pede um novo login da Apple na confirmação e envia o código de autorização, que o servidor troca por um token e revoga. Isso exige uma chave privada da Apple no servidor, **que ainda não existe**: o código recebido é descartado.

A [TN3194](https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple) (lida em 27/12/2026) diz:

- A revogação por programa usa o endpoint `/auth/revoke` e exige um token de renovação ou de acesso.
- Sem token nem código, a conta é excluída do mesmo jeito, o aluno é orientado a [revogar o acesso à mão](https://support.apple.com/en-us/102571) e o app trata o aviso de credencial revogada, voltando ao estado sem login.
- O fluxo que a nota recomenda é validar o código **no cadastro** e guardar o token de renovação.

Consequências:

- Enquanto não houver a chave, o app orienta **todo** aluno com login Apple a revogar o acesso à mão. A nota prevê esse caminho para quem não tem token nem código, então ele não deve ser o definitivo. `[PRECISA ESCLARECER: se a loja aceita a primeira publicação assim; a recomendação é configurar a chave antes]`
- O app precisa observar `credentialRevokedNotification` e encerrar a sessão.
- O código de autorização vale uma vez e por cinco minutos, segundo a descrição do campo repetida em [bibliotecas de terceiros](https://pkg.go.dev/github.com/perfect-panel/server/pkg/oauth/apple); não foi confirmado numa página da Apple. Hoje a troca é feita pelo Worker. Com a fila atrasada, o código vence e a revogação se perde com apenas um aviso no log. Ao configurar a chave, trocar o código **na própria API**, no pedido de exclusão, ou guardar o token no cadastro.

### 4.4 Exclusão pela web

A loja do Google pede uma página fora do app. Como não há e-mail guardado, a pessoa se identifica entrando com o mesmo Google ou Apple. **[padrão]:** esse login nunca cria conta. O app e a página usam a mesma rota; a página envia `createIfMissing: false` e, sem conta para aquele login, recebe `404` `ACCOUNT_NOT_FOUND`. `[PRECISA ESCLARECER: se a página terá login ou um canal de atendimento, e quem a hospeda]`

## 5. Retenção: opções

| Dado | Opções | Recomendação técnica |
| --- | --- | --- |
| Fotos | Apagar após corrigir; 30 dias; até excluir a conta | Apagar após corrigir (**aprovado em 27/12/2026**) |
| Transcrição e resultado | 12 meses; até excluir a conta | Até excluir a conta, porque o histórico é parte do produto |
| Tokens de renovação expirados ou revogados | Manter; limpar | Limpar 30 dias depois |
| `command_log`, outbox publicado, eventos processados | Manter; limpar | Limpar depois de 90 dias. `[PRECISA ESCLARECER: prazo compatível com reenvios do app]` |
| Logs | 14, 30 ou 90 dias | 30 dias |
| Backups | Manter 3 mensais; reduzir | Manter, informando o prazo (**aprovado em 27/12/2026**) |

A limpeza periódica foi implementada no relay e aguarda o merge: outbox publicado há 7 dias, sessões encerradas há 30, `command_log` e eventos processados há 90. Os prazos de 30 e 90 dias precisam de aprovação.

**Acesso e portabilidade:** o art. 18 da LGPD prevê que a pessoa consulte seus dados. Uma exportação (`RequestDataExport`) fica como proposta futura, se o jurídico pedir.

## 6. Modelo de domínio (DDD)

**Contexto:** conta (`account`).

| Agregado | Regras |
| --- | --- |
| `Account` | Estados `active`, `deleting`, `deleted`. Em `deleting`, nenhum comando é aceito. |
| `Consent` | Por finalidade e versão; o histórico de aceites e revogações não é reescrito. |

**Eventos:** `AccountDeletionRequested` e `AccountDeleted`, com o `userId` como `aggregateId`.

| Termo | Significado |
| --- | --- |
| Consentimento | Aceite explícito de uma finalidade, em uma versão do texto. |
| Exclusão | Remoção dos dados e do vínculo com o login. |
| Retenção | Prazo pelo qual um dado é mantido. |

## 7. Casos de teste (TDD)

| # | Dado | Quando | Então |
| --- | --- | --- | --- |
| 1 | Aluno sem consentimento | `SubmitEssay` | `CONSENT_REQUIRED`; nada gravado nem reservado. |
| 2 | Versão nova do texto | Envio com aceite antigo | `CONSENT_REQUIRED`. |
| 3 | Consentimento revogado | `SubmitEssay` | Recusado. |
| 4 | Pedido de exclusão | Resposta | `202`; sessões revogadas na hora. |
| 5 | Conta em exclusão | Qualquer comando ou renovação | Recusado. |
| 6 | Exclusão concluída | Consulta ao banco | Nenhuma linha do aluno fora do registro mínimo. |
| 7 | Exclusão interrompida | Nova tentativa | Conclui sem erro. |
| 8 | Correção em andamento | Conta excluída | O Worker termina sem gravar o resultado; o custo da IA fica sem vínculo. |
| 9 | Outro aluno | Exclusão | Dados dele intactos. |
| 10 | Backup restaurado | Reaplicação | A conta excluída continua excluída. |
| 11 | Falha temporária ao revogar na Apple | Exclusão | Os dados são apagados e a revogação é tentada de novo. Uma recusa definitiva é registrada no log e não se repete. |
| 12 | Novo login depois da exclusão | Login | Conta nova, sem histórico. |
| 13 | Redação na fila e consentimento revogado (proposta) | Worker | Nenhuma chamada à IA; `CONSENT_REVOKED`, cota devolvida, fotos apagadas. |
| 14 | Revogação entre a transcrição e a correção (proposta) | Worker | A correção não é chamada; a transcrição é apagada; o envio conta no teto. |
| 15 | Revogado e autorizado de novo antes do Worker (proposta) | Worker | A correção segue. |
| 16 | Transcrição com até 7 linhas já gravada e consentimento revogado (proposta) | Nova tentativa | `TOO_SHORT`, sem chamada à IA; a transcrição permanece. |

## 8. Perguntas

Para o produto:

1. Quais são os demais prazos do §5? A exclusão (opção A) e o prazo dos backups já foram aprovados.
2. Qual a idade mínima, e como lidar com menores?
3. Os anúncios do plano gratuito continuam previstos? Eles precisam respeitar a restrição de publicidade para menores.
4. Como será a página de exclusão na web?

Para o jurídico:

1. Qual a base legal de cada dado, e o que é preciso para adolescentes?
2. A Lei 15.211/2025 se aplica ao app? O que exige?
3. Como formalizar a transferência internacional e os contratos com os provedores?
4. Quais prazos de retenção são obrigatórios, inclusive em backups?
5. Quem é o controlador, o encarregado e o canal de atendimento?
