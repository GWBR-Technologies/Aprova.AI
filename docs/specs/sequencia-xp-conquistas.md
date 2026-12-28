# Especificação: sequência de dias, XP e conquistas

**Estado:** proposta, ainda sem aprovação. A sequência começa a ser implementada como recomendada, e XP e conquistas ficam de fora. **[padrão]** marca a recomendação.
**Data:** 28/12/2026.
**Documentos relacionados:** [desempenho e revisão](desempenho-e-revisao.md), [questões no app e offline](questoes-no-app-e-offline.md) e [assinatura](assinatura-premium.md).

## 1. O que lançar

| Recurso | No lançamento **[padrão]** | Motivo |
| --- | --- | --- |
| Sequência de dias | **Sim** | Regra simples, e os dados já chegam ao servidor. |
| XP e nível | Não | Pede equilíbrio de pontos que só se acerta com uso real, e não mede aprendizado. |
| Conquistas (*badges*) | Não | Vêm depois, derivadas dos mesmos fatos (§5). |
| Meta diária em XP e desafio da semana | Não | Dependem de XP e de conteúdo que alguém precisaria criar. |

As telas de início, conquistas e compartilhamento mostram hoje sequência, XP, nível e *badges* **de exemplo**. No lançamento, **[padrão]** a tela de início mostra só a sequência real, e conquistas e compartilhamento ficam escondidas. Nada de exemplo aparece para o aluno.

## 2. Regras da sequência [padrão]

| Regra | Definição |
| --- | --- |
| Dia de estudo | Um dia em `America/Sao_Paulo` com pelo menos um destes: 5 questões diferentes respondidas, 15 minutos de foco, um simulado concluído ou uma redação enviada. Os valores são constantes. |
| Data do fato | A do aparelho: hora da resposta, fim do simulado, fim da sessão de foco, envio da redação. Data no futuro vale como a do recebimento. |
| Fim da sessão de foco | O comando não traz essa hora: vale o início mais o foco e as pausas, nunca depois do recebimento. Uma sessão que cruza a meia-noite conta no segundo dia na sequência, mas no primeiro no resumo de foco, que usa o início. |
| Simulado | Conta depois de corrigido, no dia em que terminou no aparelho. As questões respondidas nele somam às do treino, sem repetir. |
| Redação | O dia do envio. As enviadas antes de essa hora ser guardada contam no dia do recebimento. |
| Sequência atual | Dias de estudo seguidos que terminam hoje ou ontem. Hoje sem estudo ainda não a quebra. |
| Recorde | A maior sequência já feita. |
| Resposta que chega atrasada | Conta no dia em que foi feita, e a sequência é refeita. Quem estudou sem conexão não perde o dia. |
| Folga e recuperação | Não há. |

Sem compra de proteção de sequência e sem aviso que explore o medo de perder: boa parte do público é menor de idade. A tela de planos, que hoje promete "XP em dobro e proteção de sequência", precisa perder o item ([assinatura](assinatura-premium.md) §2.3).

## 3. Contrato (SDD)

`GetStudyStreak`, `GET /v1/me/study-streak`.

```ts
export type StudyStreakView = {
  current: number;
  longest: number;
  today: { questions: number; focusSeconds: number; done: boolean };
  week: { date: string; studied: boolean }[];   // os 7 dias terminados hoje
  asOf: string;
};
```

Sem comando nem evento novo. O servidor guarda as quantidades de cada dia e aplica a meta na leitura: se a meta mudar, a sequência passada muda junto, sem reconstrução. Uma projeção de atividade por dia, alimentada por `QuestionAnswered`, `MockExamProcessed`, `RoutineProgressRecorded` e `EssaySubmitted`, recalculada a partir do write store, do mesmo modo que o progresso por questão. Entra na exclusão de conta.

Sem conexão, o app mostra a última cópia somada ao que fez no aparelho, pela mesma regra.

## 4. Modelo de domínio (DDD)

| Objeto | Regras |
| --- | --- |
| `StudyDay` | Aluno e data, com os totais do dia. Derivado, nunca editado. |
| `Streak` | Função pura dos dias de estudo: atual e recorde. |

## 5. Depois do lançamento: rascunho para discutir

Quando houver uso real, a ordem sugerida é conquistas antes de XP, porque cada uma é um fato verificável e não precisa de equilíbrio.

| Conquista | Regra proposta |
| --- | --- |
| 100 questões | 100 questões diferentes respondidas. |
| 7 e 21 dias | Sequência recorde. |
| Primeira redação | Uma redação corrigida. |
| Matéria dominada | Pelo menos 20 questões da matéria, com 80% de acerto na última resposta. |
| Simulado completo | Um simulado concluído sem questão em branco. |

Nenhuma conquista exclusiva do Premium. Se houver XP, ele deve ser calculado dos mesmos fatos, sem saldo gravado, para poder ser refeito quando a regra mudar.

## 6. Casos de teste (TDD)

| # | Dado | Quando | Então |
| --- | --- | --- | --- |
| 1 | 4 questões no dia | Consulta | Dia ainda não conta; `done` falso. |
| 2 | A mesma questão 5 vezes | Consulta | Conta uma. |
| 3 | Estudou ontem e não hoje | Consulta | Sequência mantida. |
| 4 | Sem estudo ontem e hoje | Consulta | Sequência 0; recorde mantido. |
| 5 | Resposta às 23h59 e outra às 00h01 de Brasília | Projeção | Dias diferentes. |
| 6 | Resposta sem conexão enviada dois dias depois | Projeção | Conta no dia certo. |
| 7 | Evento entregue duas vezes | Projetor | Mesmos totais. |
| 8 | Conta excluída | Banco | Nenhuma linha do aluno. |

## 7. O que aprovar

| Pergunta | Recomendação |
| --- | --- |
| Lançar só a sequência? | Sim. |
| Dia de estudo com 5 questões, 15 minutos de foco, um simulado ou uma redação? | Sim. |
| Sem folga nem recuperação comprada? | Sim. |
| Esconder conquistas e compartilhamento até existirem regras? | Sim. |
