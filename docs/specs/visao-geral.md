# Especificações: visão geral

As especificações desta pasta detalham temas que ainda não têm contrato. Elas **não substituem** `docs/ARQUITETURA.md`: o que for aprovado passa para lá e para `contracts/`. Atualizado em 28/12/2026.

## Índice

| Especificação | Tema | Estado |
| --- | --- | --- |
| [Redação por foto](redacao-por-foto.md) | Envio, limites, cota, transcrição e retenção | Contrato, bibliotecas e retenção da foto aprovados; limites e provedor em aberto |
| [Correção de redação](correcao-redacao.md) | Rubrica, resultado, validação e custo | Aprovada para o Enem; Fuvest e validação da amostra em aberto |
| [Questões e simulados](questoes-e-simulados.md) | Acervo, licença, carga, gabarito e nota | Acervo, decisões, imagens e entrada das provas do Enem aprovados; demais contratos propostos |
| [Questões no app e modo offline](questoes-no-app-e-offline.md) | Pacote, diferenças e o que funciona sem conexão | Pedido do produto e limite do simulado aceitos; demais regras propostas |
| [Desempenho e revisão de erros](desempenho-e-revisao.md) | Indicadores, fila de revisão e treino sem recomeçar | Proposta |
| [Sequência, XP e conquistas](sequencia-xp-conquistas.md) | O que lançar e as regras da sequência | Proposta |
| [Assinatura do Premium](assinatura-premium.md) | Lojas, integração, planos, preço, restauração e reembolso | Lojas, planos, preço e RevenueCat aprovados; demais regras propostas |
| [Relato de problemas](feedback.md) | Botão, envio, consulta da equipe e guarda | Pedido do produto; desenho proposto |
| [Privacidade e exclusão de conta](privacidade-e-exclusao-de-conta.md) | Inventário, consentimento, exclusão e retenção | Consentimento e exclusão aprovados; o resto depende do produto e de parecer jurídico |

## O que já está decidido

| Decisão | Data |
| --- | --- |
| Login só com Google e Apple. | 02/11/2026 |
| Redação por foto, com transcrição e correção pela IA. | 02/11/2026 |
| A foto é a única forma de envio da redação. | 27/12/2026 |
| Correção exclusiva do Premium, 5 por mês. | 27/12/2026 |
| Temas e questões de provas anteriores, começando pelo Enem. | 27/12/2026 |
| Só se publica conteúdo com uso liberado; o simulado mostra acertos. | 27/12/2026 |
| O aluno autoriza o uso da IA antes da primeira foto. | 27/12/2026 |
| Envio por foto como especificado: a foto é apagada depois da correção, e a ilegível não consome a cota. | 27/12/2026 |
| Imagens das provas em espaço privado separado, servidas pela API. | 27/12/2026 |
| Excluir a conta apaga os dados do aluno; os backups expiram em cerca de três meses. | 27/12/2026 |
| Texto das questões no app, imagens pela API; o que depende de internet não aparece sem conexão. | 28/12/2026 |
| A correção começa pelo Enem: cinco competências de 0 a 200, total de 0 a 1000. | 27/12/2026 |
| Texto de até 7 linhas não gasta a cota; no máximo 10 envios com falha por mês. | 27/12/2026 |
| Premium vendido só pelas lojas, mensal (R$ 39,99) e anual (R$ 407,90, 15% de desconto), sem teste grátis; RevenueCat como intermediário. | 28/12/2026 |
| As provas do Enem entram como `cleared`, com crédito e licença na tela; Fuvest fica fora; a equipe classifica os assuntos. | 28/12/2026 |
| Sem conexão, nenhum simulado do Enem começa. | 28/12/2026 |
| O aluno pode relatar um problema, e a equipe consulta os relatos por API. | 28/12/2026 |

## Pendências

| Pendência | Quem decide | Onde | O que trava |
| --- | --- | --- | --- |
| Validação da amostra e rubrica da Fuvest | Produto | [Correção](correcao-redacao.md) §13 | Liberação da correção real e temas da Fuvest |
| Provedor e conta de armazenamento, limites do envio e retenção da transcrição | Produto e jurídico | [Foto](redacao-por-foto.md) §6 | Envio de fotos em produção |
| Autorizações da Fuvest e da Comvest | Produto e bancas | [Questões](questoes-e-simulados.md) §3 | Conteúdo dessas provas |
| Idade mínima, anúncios, página de exclusão na web, demais prazos e transferência internacional | Produto e jurídico | [Privacidade](privacidade-e-exclusao-de-conta.md) §8 | Publicação nas lojas |
| Restauração, arrependimento e valores aceitos pelas lojas | Produto e jurídico | [Assinatura](assinatura-premium.md) §10 | Venda do Premium |
| Regras do modo offline e do pacote | Produto | [Offline](questoes-no-app-e-offline.md) §7 | Aprovação das telas |
| Regras de desempenho e de revisão | Produto | [Desempenho](desempenho-e-revisao.md) §7 | Aprovação das telas |
| Sequência, XP e conquistas | Produto | [Sequência](sequencia-xp-conquistas.md) §7 | As telas correspondentes |

## Ordem sugerida

1. Conta de armazenamento, porque trava o envio das fotos.
2. Envio por foto e rubrica do Enem, para fechar a primeira redação corrigida.
3. Carga do Enem e simulados.
4. Exclusão de conta, antes de qualquer publicação nas lojas.

## Glossário comum

| Termo | Significado | No código |
| --- | --- | --- |
| Aluno | Pessoa que usa o app. | `userId` |
| Vestibular | Enem, Fuvest, Unicamp ou outro. | `ExamId` |
| Prova | Uma aplicação de um vestibular. | `ExamPaper` |
| Questão | Item objetivo de uma prova. | `Question` |
| Gabarito | Resposta oficial, com versão. | `answerKeyVersion` |
| Simulado | Uma prova inteira, com tempo. | `MockExam` |
| Tema | Proposta de redação de uma prova. | `EssayTheme` |
| Redação | Texto do aluno enviado por foto. | `Essay` |
| Página | Uma foto da folha. | `page` |
| Transcrição | O texto copiado da foto. | `transcript` |
| Rubrica | Critérios e escala de um vestibular. | `rubric` |
| Cota | Correções disponíveis no mês. | `essayQuota` |
| Prompt | Instrução versionada enviada à IA. | `promptVersion` |
| Consentimento | Aceite explícito de uma finalidade. | `Consent` |

## Sobre os casos de teste

Cada especificação termina com casos de teste descritos, sem implementação. Eles valem como critério de aceite de quem implementar.
