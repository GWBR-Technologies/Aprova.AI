# Especificação: desempenho e revisão de erros

**Estado:** proposta. As regras marcadas com **[padrão]** são recomendações à espera de aprovação, e os valores ficam em constantes para mudar com facilidade.
**Data:** 28/12/2026.
**Documentos relacionados:** [questões e simulados](questoes-e-simulados.md), [correção de redação](correcao-redacao.md) e [privacidade](privacidade-e-exclusao-de-conta.md).

## 1. Objetivo e escopo

Mostrar ao aluno o que ele já fez e como está indo, fazer a questão errada voltar para revisão e impedir que o treino recomece do zero. Fora do escopo: nota estimada, TRI, "onde focar", sequência de dias, XP e conquistas.

Os dados já existem no servidor: respostas do treino, resultados de simulados, correções de redação e sessões de foco. Falta projetá-los e consultá-los. Não há comando nem evento novo.

## 2. Regras

### 2.1 Desempenho [padrão]

| Indicador | Regra |
| --- | --- |
| Questões respondidas | Questões **distintas**, do treino e dos simulados. |
| Acertos | Quantas delas a **última** resposta acertou, pelo gabarito vigente. |
| Por área e por matéria | Matéria só quando a questão tem uma. |
| Matéria forte e fraca | Maior e menor proporção de acertos entre as que têm pelo menos 10 questões; no empate, a mais respondida. Com menos de duas, não há. |
| Simulados | Acertos sobre o total dos 10 mais recentes, sem converter em nota. |
| Redações | Notas por competência das 10 mais recentes de cada rubrica. Texto insuficiente (`TOO_SHORT`) fica de fora, porque pode ser foto incompleta. |
| Foco | Tempo dos últimos 7 dias, dia a dia, e o total de 30. |

Contar a última resposta, e não cada tentativa, evita que a revisão repetida infle o número de acertos.

As telas de exemplo falam em nota estimada e em distância até o objetivo. Isso continua de fora: não há como estimar a nota com o que existe.

### 2.2 Revisão de erros [padrão]

| Situação | Resultado |
| --- | --- |
| Errou, no treino ou num simulado | Entra na fila e vence em **1 dia**. A sequência de acertos zera. |
| Acertou na data de vencimento ou depois | Primeiro acerto: vence em **3 dias**. Segundo: em **7 dias**. Terceiro: **sai da fila**. |
| Acertou antes de vencer | Não muda a fila, para três acertos seguidos no mesmo dia não encerrarem a revisão. |
| Errou de novo, mesmo depois de ter saído | Recomeça. |
| Deixou em branco num simulado | Não entra: não houve resposta. |
| Questão anulada ou retirada | Sai da fila e, se anulada, das contagens. |

As datas seguem `America/Sao_Paulo`.

### 2.3 Treino sem recomeçar

`GetPracticeQuestions` aceita `status=unanswered`, que pula as questões já respondidas, e traz em cada uma a última resposta. Sem o parâmetro, a consulta se comporta como hoje. Quando não sobra nada, o app oferece ver todas de novo.

## 3. Contratos (SDD)

| Consulta | Rota | Resposta | Mudança |
| --- | --- | --- | --- |
| `GetPerformanceSummary` | `GET /v1/me/performance` | `PerformanceSummaryView` | Ganha campos definidos no lugar de `data`. |
| `GetReviewQueue` | `GET /v1/me/review-queue?exam=&area=&subject=&after=&limit=` | `ReviewQueueView` | Nova. |
| `GetPracticeQuestions` | `GET /v1/questions?...&status=` | `PracticeQuestionsView` | `status` e `lastAnswer`. |

```ts
export type PerformanceSummaryView = {
  questions: {
    total: AccuracyTotals;                       // { answered, correct }
    byArea: AreaAccuracy[];                      // as quatro áreas
    bySubject: SubjectAccuracy[];
    strongestSubject: SubjectAccuracy | null;
    weakestSubject: SubjectAccuracy | null;
  };
  mockExams: { completed: number; recent: MockExamScore[] };
  essays: { corrected: number; byRubric: { rubricId: 'enem' | 'fuvest'; recent: EssayScore[] }[] };
  focus: { days: FocusDay[]; last30DaysSeconds: number };
  reviewDueCount: number;
  asOf: string;
};

export type ReviewItem = PracticeQuestion & {
  dueOn: string;        // 'AAAA-MM-DD' em America/Sao_Paulo
  streak: number;       // 0, 1 ou 2
  timesWrong: number;
  lastWrongAt: string;
};

export type ReviewQueueView = {
  items: ReviewItem[];  // só as vencidas até hoje, da mais atrasada para a mais nova
  nextAfter: string | null;
  dueCount: number;
  scheduledCount: number;
  masteredCount: number;
  bySubject: { area: StudyArea; subject: string | null; due: number }[];
  asOf: string;
};

export type LastAnswer = { selectedOption: OptionId; correct: boolean; answeredAt: string };
// PracticeQuestion ganha: lastAnswer: LastAnswer | null;
```

A revisão envia o mesmo `AnswerQuestion` do treino. As questões vêm com gabarito, então a revisão também funciona sem conexão com o que já foi carregado.

## 4. Projeção

Uma linha por aluno e questão, no read store, com a última resposta, a sequência, o vencimento, o número de erros, a área e a matéria.

- A linha é **recalculada** a partir de todas as respostas do aluno àquela questão, em ordem de data, e não somada a cada evento. Assim o projetor é idempotente, aceita resposta que chega atrasada do app sem conexão e serve à reconstrução.
- A data de uma resposta de treino é a do comando; a de um simulado, a do fim dele. Data no futuro vale como a do recebimento.
- Dispara com `QuestionAnswered` e `MockExamProcessed`, que se repete quando o gabarito muda.
- Um comando de operador reconstrói as linhas do que já foi gravado. O outbox só guarda eventos por 7 dias, então a fonte é o write store.
- A exclusão de conta apaga as linhas, como as demais projeções.

O desempenho pode ser montado na leitura, a partir dessa projeção e das que já existem (simulados, redações e foco), ou materializado. A escolha é do backend; a consulta não lê o write store.

## 5. Modelo de domínio (DDD)

**Contexto:** desempenho (`performance`). Ele só lê fatos de outros contextos, pelos eventos.

| Objeto | Regras |
| --- | --- |
| `QuestionProgress` | Identidade aluno e questão. Estados: sem erro, na fila, dominada. É derivado das respostas e nunca editado à mão. |
| `ReviewSchedule` | Função pura das respostas em ordem: devolve sequência, vencimento e número de erros. |

| Termo | Significado |
| --- | --- |
| Respondida | Questão com pelo menos uma resposta, no treino ou num simulado. |
| Vencida | Questão da fila cuja data de revisão chegou. |
| Dominada | Saiu da fila com três acertos seguidos. |

## 6. Casos de teste (TDD)

Especificados, sem implementação.

| # | Dado | Quando | Então |
| --- | --- | --- | --- |
| 1 | Resposta errada hoje | Projeção | Na fila, vence amanhã; não aparece hoje. |
| 2 | Vencida hoje, acerta | Projeção | Vence em 3 dias, sequência 1. |
| 3 | Três acertos, cada um na data | Projeção | Sai da fila e conta como dominada. |
| 4 | Três acertos no mesmo dia do erro | Projeção | Continua vencendo no dia seguinte, sequência 0. |
| 5 | Erra com sequência 2 | Projeção | Sequência 0, vence em 1 dia, um erro a mais. |
| 6 | Evento entregue duas vezes | Projetor | Mesma linha. |
| 7 | Resposta antiga chega depois de uma nova | Projetor | O resultado é o da ordem das datas. |
| 8 | Gabarito corrigido | Novo processamento | Acerto e fila refeitos com o gabarito vigente. |
| 9 | Questão anulada | Projeção | Fora da fila e das contagens. |
| 10 | Em branco num simulado | Projeção | Não conta e não entra na fila. |
| 11 | Mesma questão respondida cinco vezes | Desempenho | Conta uma, pela última resposta. |
| 12 | Uma só matéria com 10 questões | Desempenho | Sem matéria forte nem fraca. |
| 13 | Todas respondidas | `status=unanswered` | Lista vazia; sem o parâmetro, todas. |
| 14 | Aluno sem nada | Desempenho e fila | Zeros e listas vazias, sem erro. |
| 15 | Reconstrução | Comando de operador | Mesmas linhas que o projetor produziria. |
| 16 | Conta excluída | Banco | Nenhuma linha do aluno. |

## 7. O que aprovar

| Pergunta | Recomendação |
| --- | --- |
| Contar a última resposta de cada questão, e não cada tentativa? | Sim. |
| Revisão em 1, 3 e 7 dias, saindo com três acertos seguidos? | Sim. |
| Questão em branco no simulado fica fora da fila? | Sim. |
| Matéria forte e fraca com pelo menos 10 questões? | Sim. |
