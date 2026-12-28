# Especificação: questões no app e modo offline

**Estado:** o pedido é do produto, de 28/12/2026: o texto das questões fica no app, as imagens vêm pela API, e o que depende de internet não aparece sem conexão. Também foi aceito, em 28/12/2026, que sem conexão nenhum simulado do Enem começa. O restante do desenho é proposta, e as regras marcadas com **[padrão]** esperam aprovação.
**Data:** 28/12/2026.
**Documentos relacionados:** [questões e simulados](questoes-e-simulados.md), [desempenho e revisão](desempenho-e-revisao.md) e [privacidade](privacidade-e-exclusao-de-conta.md).

## 1. Objetivo e escopo

Guardar no aparelho o texto, as alternativas, o gabarito e os assuntos, buscar as imagens pela API e ter **uma regra só** de modo offline para o app inteiro.

"Sem conexão" é o aparelho sem nenhuma internet. Dados móveis valem tanto quanto Wi-Fi.

Medida sobre rascunhos do Enem de 2022 a 2026: 925 itens ocupam 1,7 MB em JSON, ou 0,42 MB comprimidos. 339 itens têm imagem (37%), e cada uma das dez provas tem pelo menos 11.

## 2. Regras

| Regra | Definição |
| --- | --- |
| Marca de conexão | `requiresConnection`: a questão tem imagem no enunciado ou em alguma alternativa. Calculada por quem gera o pacote, nunca pelo app. |
| Sem conexão | Questão marcada **não aparece**, mesmo que a imagem já tenha sido baixada antes. |
| Exceção **[padrão]** | Simulado que começou com internet continua sem ela, com as imagens já baixadas. |
| Começar um simulado | Prova com questão marcada só começa com internet, e o cronômetro só anda depois de baixar as imagens. **[padrão]** |
| Demais recursos | Aparece sem conexão o que está guardado no aparelho. O resto some, com um aviso discreto. |
| Envio pendente | O que já está no outbox segue sendo enviado quando a conexão volta. |

**Consequência:** como as dez provas do Enem têm imagem, **sem conexão não se começa nenhum simulado do Enem**, e cerca de um terço das questões some do treino.

## 3. O pacote (SDD)

Um arquivo JSON entra no build. Na primeira abertura, o app importa o arquivo para o SQLite e passa a ler de lá, por índices e em páginas, sem carregar tudo na memória. As diferenças têm o mesmo formato, então existe um caminho só de gravação.

```ts
export type ContentPack = {
  schemaVersion: 1;
  revision: number;        // revisão do acervo publicado; 0 no pacote vazio
  generatedAt: string;
  papers: PackPaper[];     // ExamPaper + mockExam, requiresConnection
  questions: PackQuestion[];
  topics: { topicId: string; subject: string; name: string }[];
};

export type PackQuestion = Question & {
  correctOption: OptionId | null; // null: anulada
  answerKeyVersion: number;
  explanation: ContentBlock[] | null;
  requiresConnection: boolean;
};
```

- Questão anulada fica fora do treino e continua no simulado.
- Só entra o que está **publicado**, ou seja, com licença `cleared`.
- O arquivo **não vai para o repositório**, que é público. Um build sem ele funciona e mostra o estado vazio.
- Ao atualizar o app, o pacote novo substitui o local só se a revisão dele for maior.
- Temas de redação não entram: a redação precisa de internet para ser enviada.

### 3.1 Correção e retirada sem versão nova [padrão]

`GET /v1/content/changes?since={revision}&schema=1`, autenticado, devolve o que mudou: provas, questões e assuntos novos ou alterados, e os identificadores retirados. O app pede ao abrir e quando a conexão volta, no máximo uma vez por hora, aplica cada página numa transação e **só grava a revisão depois da última**. Repetir é inofensivo.

- A revisão acompanha o relógio, em segundos: é o maior entre a anterior mais 1 e a hora atual. Com um contador simples, depois de restaurar um backup ela poderia alcançar a dos aparelhos com outro conteúdo, e eles não receberiam a correção.
- `reset: true` quando a revisão do app não serve (por exemplo, maior que a do servidor). Vem **só na primeira página**. O app troca o acervo inteiro de uma vez, depois da última página, para uma interrupção não deixar o acervo pela metade.
- Prova retirada inteira vem em `removedPaperIds`, sem listar as questões: o app apaga as dela junto.
- **Limite:** depois de restaurar um backup, um app que não se conectar antes da próxima publicação pode manter um item que o backup não tem, até esse item ser publicado ou retirado de novo.
- Um formato que o app não conhece é ignorado, e o pacote atual continua valendo.
- A retirada só alcança quem se conecta. E a versão publicada na loja continua levando o pacote antigo: **numa retirada por direito de uso, publicar também uma versão nova do app**.

### 3.2 Gabarito e resultado [padrão]

O gabarito vai no pacote, porque o treino sem conexão precisa mostrar certo ou errado na hora. No simulado, a tela não o mostra antes do fim.

O **resultado do simulado continua vindo do servidor**: sem conexão, o envio fica na fila e a tela diz que o resultado chega quando houver internet. A alternativa, corrigir também no app, mostraria o resultado na hora, ao custo de manter a regra de correção em dois lugares.

Quem tem o app consegue ler o pacote, gabarito incluído. Os gabaritos das provas são públicos, e o simulado serve ao próprio aluno.

### 3.3 O que o servidor ainda serve

| Rota | Situação |
| --- | --- |
| `GET /v1/content/changes` | Nova. |
| `GET /v1/content-assets/{assetId}` | Igual: imagens. |
| `GET /v1/me/question-progress` | Nova: o que o aluno respondeu e a situação da revisão, só com identificadores. |
| `AnswerQuestion`, `CompleteMockExam` | Iguais no contrato. |
| `GetExamPaperList`, `GetExamPaperQuestions`, `GetTopicList`, `GetPracticeQuestions` | O app deixa de usar. Como nenhuma versão foi publicada, podem sair depois. |

`AnswerQuestion` passa a aceitar questão que **já foi** publicada, porque o aluno pode ter respondido sem conexão antes de saber da retirada.

### 3.4 Progresso e fila de revisão

```ts
export type QuestionProgress = {
  questionId: string;
  selectedOption: OptionId;  // última resposta
  answeredAt: string;
  review: { dueOn: string | null; streak: number; timesWrong: number; lastWrongAt: string } | null;
};
```

`review` nulo é quem nunca errou; `dueOn` nulo é a questão dominada. A consulta devolve a lista inteira, em páginas. O app guarda a cópia e monta a fila, os filtros e o "ainda não respondidas" com o texto local.

O app grava cada resposta também no aparelho. Por questão, vale a de `answeredAt` mais novo, entre a local e a do servidor. Uma questão respondida depois do que o servidor sabe sai da fila do dia até ele alcançar.

## 4. O que funciona sem conexão

| Tela ou recurso | Sem conexão |
| --- | --- |
| Entrar pela primeira vez | Não: o login precisa de internet. Quem já entrou continua dentro. |
| Assuntos e treino | **Sim**, sem as questões marcadas. Assunto que fica sem questão some. |
| Explicação com imagem | A questão aparece; a imagem dá lugar à descrição. |
| Revisão de erros | **Sim**, com a última cópia do progresso mais as respostas locais, sem as marcadas. |
| Lista de simulados | Só provas sem imagem (hoje, nenhuma do Enem) e o simulado em andamento. |
| Simulado em andamento e conclusão | **Sim**. O envio espera na fila. |
| Resultado e histórico de simulados | Só o que ainda está na fila, como pendente. |
| Pomodoro, Flowtime e 52/17 | **Sim**. A sessão vai para o outbox. Os totais do dia, que vêm do servidor, somem. |
| Cronograma e perfil de estudo | **Sim**, pela cópia da última resposta guardada no aparelho; a edição vai para o outbox. **[padrão]** |
| Lembretes locais | **Sim**, os já agendados. |
| Ouvir | **Sim**, com a voz do aparelho. |
| Desempenho | Não: é calculado no servidor. |
| Redação: temas, nova redação, lista e resultado | Não. O que já está na fila aparece como pendente e é enviado depois. **[padrão]** |
| Uso de IA, plano Premium e excluir conta | Não. |
| Assistente por texto e voz | Não. |
| Avisos do servidor e links externos, como a prova oficial | Não. |

Sem conexão, a tela que perde itens mostra um aviso curto, por exemplo "Algumas questões precisam de internet e estão escondidas". Se a conexão cair no meio do treino, a questão aberta continua, e as próximas marcadas são puladas.

As telas que hoje mostram dados de exemplo seguem esta regra quando passarem a ter dados reais.

## 5. Modelo de domínio (DDD)

| Contexto | Objeto | Regras |
| --- | --- | --- |
| Conteúdo | `ContentRevision` | Número que só cresce, ligado ao relógio (§3.1). Cada publicação, correção de gabarito e retirada avança e registra o que mudou. |
| App | `ContentLibrary` | Acervo local numa revisão. Aplica um pacote ou uma diferença por inteiro, ou não aplica. |
| App | `Availability` | Função única de (item, há conexão, simulado em andamento) para "aparece ou não". Toda tela usa a mesma. |

| Termo | Significado |
| --- | --- |
| Pacote | O acervo publicado, num arquivo que vai dentro do app. |
| Diferença | O que mudou desde uma revisão. |
| Questão marcada | Questão com `requiresConnection`. |

A exclusão de conta apaga o progresso e as cópias do aluno no aparelho. O pacote não é dado do aluno e fica.

## 6. Casos de teste (TDD)

Especificados, sem implementação. Usam questões inventadas.

| # | Dado | Quando | Então |
| --- | --- | --- | --- |
| 1 | Build sem pacote | Abrir o treino | Estado vazio, sem erro. |
| 2 | Pacote embutido, sem conexão desde a instalação, sessão já aberta | Treinar | Funciona. |
| 3 | Questão com imagem numa alternativa | Gerar o pacote | `requiresConnection` verdadeiro. |
| 4 | Questão marcada com imagem em cache | Treino sem conexão | Não aparece. |
| 5 | Item `pending` ou retirado | Gerar o pacote | Fica de fora. |
| 6 | Diferença interrompida na segunda página | Próxima abertura | Revisão antiga; refaz e conclui. |
| 7 | Questão retirada | Diferença | Some do treino e da fila. |
| 8 | Gabarito corrigido | Diferença | O treino usa o novo. |
| 9 | `since` maior que a revisão do servidor | Pedido | `reset: true` na primeira página. |
| 10 | App atualizado com pacote mais antigo que o local | Abrir | Mantém o local. |
| 11 | Simulado em andamento | Perde a conexão | Continua, com as imagens. |
| 12 | Prova com imagem | Sem conexão | Não dá para começar. |
| 13 | Resposta sem conexão a questão retirada depois | Envio | Aceita. |
| 14 | Resposta ainda no outbox | Abrir a revisão | A questão não está na fila do dia. |
| 15 | Qualquer tela da tabela do §4 | Sem conexão | Comporta-se como descrito. |
| 16 | Troca completa interrompida | Próxima abertura | O acervo anterior continua inteiro. |
| 17 | Prova retirada inteira | Diferença | A prova e as questões dela somem. |
| 18 | Banco restaurado e nova publicação | Revisão nova | Maior que a de qualquer aparelho atualizado antes. |

## 7. O que aprovar

| Pergunta | Recomendação |
| --- | --- |
| Correções e retiradas chegam sem versão nova, ao conectar? | Sim. |
| O resultado do simulado continua vindo do servidor? | Sim, no lançamento. |
| Simulado já começado continua sem conexão? | Sim. |
| Envio de redação nova fica escondido sem conexão? | Sim. |
| Guardar cópia do cronograma, do perfil e do progresso? | Sim. |
| Aceitar que sem conexão nenhum simulado do Enem começa? | **Aceito em 28/12/2026.** Um botão "baixar prova para usar sem internet" pode vir depois, se fizer falta. |

O que entra no pacote é distribuído com o app. As provas do Enem podem entrar; as da Fuvest, não ([questões e simulados](questoes-e-simulados.md) §3). O arquivo real continua fora do repositório.
