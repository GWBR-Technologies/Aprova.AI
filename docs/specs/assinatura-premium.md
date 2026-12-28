# Especificação: assinatura do Premium

**Estado:** em parte aprovada, nada implementado. Aprovados em 28/12/2026: venda só pelas lojas, planos mensal e anual sem teste grátis, preços (§5) e RevenueCat como intermediário (§3). As demais regras marcadas com **[padrão]** são recomendações.
**Data:** 28/12/2026. Preços, taxas e regras de loja foram conferidos nas páginas citadas em §11 e mudam: reconferir antes de implementar.
**Documentos relacionados:** [correção de redação](correcao-redacao.md), [privacidade](privacidade-e-exclusao-de-conta.md) e `docs/ARQUITETURA.md` §4 (D9).

## 1. Objetivo e escopo

Definir como o aluno vira Premium, como deixa de ser e como o servidor fica sabendo. O direito já decidido é a correção de redação por IA, 5 por mês. Fora do escopo: anúncios, XP e conquistas.

Hoje o backend só tem a porta `EntitlementPort` e a tabela `write.entitlements`, preenchida apenas por um comando de teste. A tela de planos tem o botão desativado.

## 2. O que as lojas exigem

### 2.1 Cobrança

| Tema | App Store | Google Play |
| --- | --- | --- |
| Venda de função paga no app | Compra pela loja (*in-app purchase*) ([diretriz 3.1.1](https://developer.apple.com/app-store/review/guidelines/)). | Cobrança do Google Play ([política de pagamentos](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en), §2). |
| Alternativa no Brasil | Processador próprio no app (junto com a compra pela loja) ou oferta na web, no iOS 26.5 ou posterior ([Apple](https://developer.apple.com/support/app-distribution-in-brazil/)). Para menores de 18 anos, o processador próprio exige barreira parental e o link para a web não é permitido. | Cobrança alternativa com escolha do usuário, com a taxa reduzida em 4 pontos ([Google](https://support.google.com/googleplay/android-developer/answer/13821247)). |
| Duração mínima | 7 dias, com valor contínuo e acesso em todos os aparelhos do usuário (3.1.2). | Sem exigência equivalente nas páginas conferidas. |

**Decidido em 28/12/2026: vender só pela cobrança das lojas.** As alternativas pedem implementação, suporte e prestação de contas próprios, e boa parte do público de um app de vestibular é menor de idade.

### 2.2 Taxas

| Loja | Taxa sobre o preço pago | Observação |
| --- | --- | --- |
| Apple, padrão | 21% de comissão mais 5% de processamento | Loja do Brasil, desde 18/06/2026. |
| Apple, Small Business Program, ou após o 1º ano de assinatura | 10% mais 5% | O programa vale para quem faturou até US$ 1 milhão no ano anterior e exige [inscrição](https://developer.apple.com/app-store/small-business-program/), que passa a valer 15 dias depois do fim do mês fiscal da aprovação. |
| Google Play, assinaturas | 15% | A [página de taxas](https://support.google.com/googleplay/android-developer/answer/112622) lista a estrutura nova só para Austrália, Espaço Econômico Europeu, Japão, Reino Unido e EUA. Que o Brasil segue em 15% é leitura nossa. A estrutura nova chega aos [demais mercados até 30/09/2027](https://support.google.com/googleplay/android-developer/answer/16954621). |

A soma das duas parcelas da Apple (26% e 15%) é conta nossa. Impostos ficam de fora: `[PRECISA ESCLARECER: tributação e emissão de nota, com o contador]`.

### 2.3 Tela de oferta

| Exigência | Origem |
| --- | --- |
| Dizer o que o aluno recebe, o nome e a duração do plano, e o preço de renovação na moeda local. | [Apple](https://developer.apple.com/app-store/Subscriptions/) |
| No plano anual, o **valor cobrado** (o total do ano) é o preço em destaque. O equivalente mensal e a economia aparecem menores. | [Apple](https://developer.apple.com/app-store/Subscriptions/) |
| Botão de restaurar compras ou entrar na conta, e links para os termos de uso e a política de privacidade. | [Apple](https://developer.apple.com/app-store/Subscriptions/) |
| Se houver teste grátis: duração, preço depois, quando converte e como cancelar antes. | [Google](https://support.google.com/googleplay/android-developer/answer/9900533) e Apple |
| Meio fácil de cancelar pela internet; o app leva à central de assinaturas da loja. | [Google](https://support.google.com/googleplay/android-developer/answer/9900533) e Apple |

A tela atual precisa mudar antes de qualquer envio às lojas:

- no plano anual, mostra em destaque o equivalente mensal (R$ 14,90), e não o total;
- promete "XP em dobro e proteção de sequência", "simulados e trilha sem limite", "badges exclusivas" e "zero anúncios". XP, sequência e conquistas só aparecem com dados de exemplo, sem regra no servidor, e não há limite de simulados nem anúncios;
- oferece um adicional de revisão humana da redação, sem ninguém que a faça;
- não tem restaurar compras nem os links legais;
- os preços são fixos no código. Devem vir da loja.

**[padrão]:** a oferta lista só o que existe no lançamento, ou seja, a correção de redação por IA (5 por mês) e, quando entregue, a evolução das notas. O adicional de revisão humana sai.

## 3. Compra direta ou serviço intermediário

| | Direta | Intermediário (RevenueCat) |
| --- | --- | --- |
| No app | [`expo-iap`](https://docs.expo.dev/guides/in-app-purchases/) (MIT, 6.8.3) | [`react-native-purchases`](https://docs.expo.dev/guides/in-app-purchases/) (MIT, 12.5.1) |
| No servidor | Validar e acompanhar as duas lojas: notificações V2 e API da App Store; notificações em tempo real (Pub/Sub) e API do Google Play, confirmando cada compra em até 3 dias, sob pena de [reembolso automático](https://developer.android.com/google/play/billing/lifecycle/subscriptions). | Um webhook e uma consulta a uma única API. |
| Custo | Nenhum além das lojas; mais código para escrever e manter. | [Gratuito](https://www.revenuecat.com/pricing.md) abaixo de US$ 2.500 de receita mensal rastreada; a partir daí, 1% da receita. |
| Terceiro com dado do aluno | Não. | Sim: identificador da conta e histórico de compras. |
| Troca depois | — | As assinaturas continuam nas lojas; trocar significa reescrever o adaptador e o acompanhamento. |

**Aprovado em 28/12/2026: RevenueCat**, com a biblioteca `react-native-purchases`. Os estados de uma assinatura (carência, retenção, reembolso, troca de plano) são o trecho mais fácil de errar, e errar significa cobrar sem liberar. Com US$ 1,00 a R$ 5,50 (hipótese), a faixa gratuita cobre cerca de 340 assinaturas mensais de R$ 39,99. O servidor continua dono do direito (§6), atrás de uma porta, para a troca ser possível.

A aprovação cobre só a biblioteca `react-native-purchases`: `react-native-purchases-ui` ou outra pedem nova aprovação. Ela exige uma versão de desenvolvimento do app (não funciona no Expo Go). O servidor fala com o RevenueCat por HTTP, sem SDK.

## 4. Regras de produto

### 4.1 Planos

Aprovados em 28/12/2026. As regras de §4.2 a §4.4 continuam **[padrão]**.

| Regra | Definição |
| --- | --- |
| Produtos | Um Premium, com cobrança mensal ou anual, no mesmo grupo de assinatura, com os mesmos direitos. |
| Teste grátis | Nenhum no lançamento. O benefício pago gasta IA, e um teste de 7 dias que atravessa a virada do mês daria até 10 correções. Pode ser ligado depois nas lojas, se a tela ler a oferta de lá. Na Apple cada pessoa usa [uma oferta introdutória por grupo](https://developer.apple.com/help/app-store-connect/manage-subscriptions/set-up-introductory-offers-for-auto-renewable-subscriptions); o Google aceita testes a partir de [3 dias](https://support.google.com/googleplay/android-developer/answer/140504?hl=en). |
| Cota | 5 por mês corrido, inclusive no plano anual. |

### 4.2 Da loja para o plano

| Situação na loja | Plano no app |
| --- | --- |
| Ativa ou renovada | `PREMIUM` até o fim do período. |
| Cancelada (renovação desligada) | `PREMIUM` até o fim do período já pago. |
| Falha de cobrança, em carência | `PREMIUM` até o fim da carência. Ligar a carência nas duas lojas; a Apple oferece 3, 16 ou 28 dias, e a proposta é 16. Como o provedor não informa quando ela termina, cada leitura libera 24 horas, renovadas pela conciliação (§6). |
| Falha de cobrança, depois da carência (retenção) | `FREE`; volta se o pagamento for recuperado. |
| Pendente (pagamento ainda não confirmado) ou pausada | `FREE`. |
| Expirada | `FREE`. |
| Reembolsada ou revogada | `FREE` imediatamente. O provedor não tem situação própria de reembolso: a assinatura chega sem acesso. |

Uma redação já aceita é concluída mesmo que o plano caia no meio.

### 4.3 Restauração e troca de conta

A assinatura pertence a **uma conta do app**, identificada pelo `userId`. Restaurar na mesma conta, em aparelho novo, sempre funciona. Restaurar em outra conta é recusado enquanto a original existir, com a orientação de entrar com o login usado na compra.

No RevenueCat isso é o comportamento ["Keep with original App User ID"](https://www.revenuecat.com/docs/projects/restore-behavior), que a própria página manda usar com cautela. O padrão deles é transferir o acesso para quem restaura, o que deixaria alternar contas para ganhar uma cota nova em cada uma. O preço da nossa escolha: quem comprou com o login da Google e entrou com o da Apple recebe um erro e pode precisar de suporte.

### 4.4 Cancelamento e reembolso

- O cancelamento é feito na loja. O app tem "Gerenciar assinatura", que abre a central da loja. Desinstalar o app [não cancela](https://support.google.com/googleplay/answer/7018481?hl=en).
- Na Apple, o reembolso é [pedido à própria Apple](https://support.apple.com/118223), que decide.
- No Google Play, o pedido pode ser feito à loja nas primeiras 48 horas; depois, [ao desenvolvedor](https://support.google.com/googleplay/answer/15574908?hl=en).
- O Código de Defesa do Consumidor dá [7 dias de arrependimento](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm) para contratação fora do estabelecimento (art. 49). **[padrão]:** no Google Play, devolver quando o aluno pedir nesse prazo. `[PRECISA ESCLARECER: como o art. 49 se aplica a assinatura vendida pelas lojas e quem responde pela devolução, com o jurídico]`

## 5. Preço

Decidido em 28/12/2026: **R$ 39,99 por mês** e anual com **15% de desconto** sobre doze mensalidades.

| Plano | Preço cobrado | Equivalente por mês | Economia no ano |
| --- | --- | --- | --- |
| Mensal | R$ 39,99 | R$ 39,99 | — |
| Anual | R$ 407,90 | cerca de R$ 33,99 | R$ 71,98 |

O valor final depende das faixas de preço das lojas. `[PRECISA ESCLARECER: se as duas lojas aceitam exatamente esses valores; conferir no cadastro dos produtos e, se não aceitarem, aprovar a faixa mais próxima]`

**O que sobra por venda**, antes de impostos e do 1% do intermediário:

| Preço pago | Taxa de 15% | Taxa de 26% (Apple padrão) |
| --- | --- | --- |
| R$ 39,99 (mensal) | R$ 33,99 | R$ 29,59 |
| R$ 407,90 (anual) | R$ 346,72 | R$ 301,85 |

**Custo por assinante:** a IA custa até cerca de US$ 0,10 por mês com a cota inteira, ou US$ 0,30 com o teto de envios com falha ([estimativa](correcao-redacao.md) §10, não medida).

O preço fica cadastrado nas lojas e o app o lê de lá, então mudar não pede versão nova. Enquanto a compra não existir, a tela mostra os valores acima, guardados num único lugar do código. Aumento para quem já assina segue as regras de cada loja. **[padrão]:** revisar o preço depois de um ciclo de vestibular, com conversão e cancelamento medidos.

## 6. Arquitetura (SDD)

A loja é a fonte da verdade sobre a assinatura. O **servidor** é a fonte da verdade sobre o direito. O app nunca decide o plano a partir da biblioteca de compra.

```mermaid
sequenceDiagram
    participant A as App
    participant L as Loja
    participant R as RevenueCat
    participant S as API
    participant W as Worker billing
    A->>L: compra (com o userId)
    L-->>R: compra e, depois, renovações
    A->>S: RefreshEntitlements
    S-->>A: 202
    R->>S: webhook
    S-->>R: 200
    S->>W: SubscriptionSyncRequested
    W->>R: consulta o assinante
    W->>W: grava write.subscriptions e write.entitlements
    A->>S: GetEntitlements
    S-->>A: PREMIUM
```

| Peça | Comportamento |
| --- | --- |
| `POST /v1/webhooks/billing` | Público, autenticado pelo cabeçalho secreto configurado no provedor. Grava o identificador do aviso (único) e a mensagem de saída na mesma transação e responde `200`. Não confia no conteúdo do aviso. |
| `RefreshEntitlements` | `POST /v1/commands/refresh-entitlements`, sem payload, com `commandId`; `202`. Usado depois de comprar ou restaurar, com limite de frequência (**[padrão]**: 10 por hora por conta, `429` `RATE_LIMITED`). |
| `SubscriptionSyncRequested` | Evento para a fila nova `billing`. O Worker lê o estado atual no provedor, então a ordem dos avisos não importa. Só grava se a leitura for mais nova que a registrada. |
| Conciliação | Tarefa periódica que repete a consulta para assinaturas perto de vencer, recém-vencidas ou em carência, estas em intervalo menor que 24 horas. O provedor tenta reentregar o aviso [por cerca de 80 minutos](https://www.revenuecat.com/docs/integrations/webhooks) e desiste. |
| `GetEntitlements` | Continua lendo pela `EntitlementPort` e ganha o campo `subscription`. |
| Porta nova | `SubscriptionProviderPort` (`getSubscriber`, `deleteSubscriber`), para o provedor ser trocável. |

Na [API v2 do RevenueCat](https://www.revenuecat.com/docs/api-v2/subscription), conferida em 28/12/2026, quem diz se há acesso é o campo `gives_access`, e não o nome da situação. A assinatura não traz o fim da carência nem uma situação de reembolso (§4.2).

```ts
// Acréscimo a EntitlementsView
subscription: {
  store: 'APP_STORE' | 'PLAY_STORE';
  period: 'MONTHLY' | 'ANNUAL';
  willRenew: boolean;
  periodEndsAt: string;   // ISO 8601 em UTC
  billingIssue: boolean;  // em carência ou retenção: o app pede para atualizar o pagamento
} | null;
```

**No app:** a biblioteca usa o `userId` como identificador da conta, só depois do login, e trocar de conta no aparelho troca o identificador antes de qualquer compra. Sem a chave pública configurada, o botão de assinar continua desativado, sem erro. Depois da compra, mostra "Confirmando sua assinatura…" e consulta `GetEntitlements` até virar `PREMIUM`; se demorar, avisa que a compra foi registrada e que a liberação continua em segundo plano. Sem conexão, não há compra.

**Compras de teste:** a [revisão da Apple compra em ambiente de teste](https://developer.apple.com/help/app-review/before-submitting-for-review/configure-in-app-purchases). Produção só libera Premium por compra de teste para contas listadas, incluída a da revisão.

**Segredos:** o cabeçalho do webhook e a chave da API do provedor ficam só no servidor. No app vai apenas a chave pública da biblioteca.

## 7. Modelo de domínio (DDD)

**Contexto:** cobrança (`billing`), separado de redação. A redação só pergunta o plano.

| Agregado | Regras |
| --- | --- |
| `Subscription` | Uma por conta. Guarda loja, produto, identificador da compra na loja, fim do período, renovação, situação e a hora da última leitura. |
| `Entitlement` | Derivado da assinatura pela tabela de §4.2. `PREMIUM` sempre com validade. |

| Termo | Significado |
| --- | --- |
| Carência | Prazo em que o acesso continua enquanto a loja tenta cobrar. |
| Retenção | Depois da carência: sem acesso, com a assinatura ainda recuperável. |
| Restaurar | Reconhecer, no aparelho atual, uma compra já feita. |

## 8. Privacidade e exclusão de conta

- O intermediário entra no inventário como terceiro, com o identificador da conta e o histórico de compras. `[PRECISA ESCLARECER: tudo o que a biblioteca coleta, para os formulários das lojas]`
- Nunca enviar nome ou e-mail ao intermediário.
- **Excluir a conta não cancela a assinatura.** Antes de confirmar, o app avisa que a cobrança continua e oferece "Gerenciar assinatura". As duas lojas pedem isso: a [Apple](https://developer.apple.com/support/offering-account-deletion-in-your-app/) manda avisar, e o [Google](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) pede o passo explicado e um caminho para fazê-lo. A página web de exclusão precisa do mesmo aviso.
- O Worker de exclusão apaga o assinante no intermediário e as linhas locais. Quem criar outra conta com a assinatura ainda ativa pode restaurá-la. `[PRECISA ESCLARECER: confirmar que a restauração funciona depois de apagar o assinante]`
- `[PRECISA ESCLARECER: que registro de compra precisa ser guardado por obrigação fiscal, e por quanto tempo]`

## 9. Casos de teste (TDD)

| # | Dado | Quando | Então |
| --- | --- | --- | --- |
| 1 | Aviso sem o cabeçalho certo | Chega ao webhook | `401`; nada gravado. |
| 2 | Aviso repetido | Chega de novo | `200`; uma só sincronização tem efeito. |
| 3 | Avisos fora de ordem | Sincronização | Vale o estado atual do provedor. |
| 4 | Compra confirmada | Sincronização | `PREMIUM` até o fim do período. |
| 5 | Renovação desligada | Antes do fim | Continua `PREMIUM`; `willRenew` falso. |
| 6 | Carência | `GetEntitlements` | `PREMIUM`, `billingIssue` verdadeiro. |
| 7 | Retenção, pausa ou pendência | Sincronização | `FREE`. |
| 8 | Reembolso | Sincronização | `FREE`; redação já aceita termina. |
| 9 | Provedor fora do ar | Sincronização | Tenta de novo; o plano não muda até a validade. |
| 10 | Aviso perdido | Conciliação | Plano corrigido. |
| 11 | Compra de teste, conta não listada, produção | Sincronização | `FREE`. |
| 12 | Assinatura de outra conta existente | Restaurar | Recusado, com orientação; a original não muda. |
| 13 | Assinante com assinatura ativa | Excluir conta | Aviso e atalho para a loja; depois, nada local nem no intermediário. |
| 14 | App diz que comprou, servidor não confirma | `SubmitEssay` | `PREMIUM_REQUIRED`. |

## 10. Aprovações

| Ponto | Definição | Situação |
| --- | --- | --- |
| Onde vender | Só pela cobrança das lojas (§2.1). | Aprovado em 28/12/2026. |
| Planos | Mensal e anual, sem teste grátis (§4.1). | Aprovado em 28/12/2026. |
| Preço | R$ 39,99 por mês e R$ 407,90 por ano (§5). | Aprovado em 28/12/2026, sujeito às faixas das lojas. |
| Como integrar | RevenueCat com `react-native-purchases` (§3). | Aprovado em 28/12/2026. |
| Tela de planos | Só benefícios que existem, sem adicional de revisão humana (§2.3). | [padrão] |
| Restauração | Assinatura presa à conta original (§4.3). | [padrão] |
| Arrependimento | Devolver em 7 dias no Google Play (§4.4). | [padrão], sujeito a parecer. |

**Antes de vender, fora do código:** contas de desenvolvedor nas duas lojas; contrato de apps pagos aceito, com dados bancários e fiscais (sem ele a compra não funciona nem na revisão da Apple); inscrição no Small Business Program; perfil de pagamentos no Google Play; conta no intermediário; termos de uso e política de privacidade publicados.

## 11. Fontes

Consultadas em 27 e 28/12/2026. Algumas páginas vieram de cópias recentes, de dias anteriores de dezembro.

- Apple: [diretrizes de revisão](https://developer.apple.com/app-store/review/guidelines/) (lidas em parte), [condições no Brasil](https://developer.apple.com/support/app-distribution-in-brazil/), [assinaturas](https://developer.apple.com/app-store/Subscriptions/), [Small Business Program](https://developer.apple.com/app-store/small-business-program/), [ofertas introdutórias](https://developer.apple.com/help/app-store-connect/manage-subscriptions/set-up-introductory-offers-for-auto-renewable-subscriptions), [notificações de servidor](https://developer.apple.com/documentation/appstoreservernotifications), [reembolso](https://support.apple.com/118223), [exclusão de conta](https://developer.apple.com/support/offering-account-deletion-in-your-app/).
- Google: [pagamentos](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en), [assinaturas](https://support.google.com/googleplay/android-developer/answer/9900533), [taxas](https://support.google.com/googleplay/android-developer/answer/112622), [ciclo de vida](https://developer.android.com/google/play/billing/lifecycle/subscriptions), [exclusão de conta](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en).
- [Expo](https://docs.expo.dev/guides/in-app-purchases/), [preços do RevenueCat](https://www.revenuecat.com/pricing.md) e versões das bibliotecas no registro do npm.
