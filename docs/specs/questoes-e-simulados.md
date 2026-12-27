# Especificação: questões, temas de redação e simulados

**Estado:** proposta. Só vale depois de aprovada; o que for aprovado passa para `contracts/` e para `docs/ARQUITETURA.md`.
**Data:** 27/12/2026.
**Documentos relacionados:** [redação por foto](redacao-por-foto.md), [correção de redação](correcao-redacao.md) e [privacidade](privacidade-e-exclusao-de-conta.md).

## 1. Objetivo e escopo

Definir o modelo da questão e do tema de redação, a origem e a licença do conteúdo, a carga, a revisão, a publicação, a versão do gabarito, o simulado e o cálculo de nota.

Fora do escopo: fila de revisão de erros, indicadores de desempenho, "onde focar", sequência e XP, que ainda não têm regra.

## 2. Decisões que já valem

Em 27/12/2026 foi decidido que os temas de redação e as questões vêm de **provas anteriores**, organizadas pelo modelo de vestibular que o aluno escolhe (Enem, Fuvest e outros).

Nenhum conteúdo é inventado: enunciado, alternativas, gabarito e tema vêm da prova publicada.

## 3. Licença do conteúdo

A decisão sobre a origem não resolve o direito de usar. Pela [Lei 9.610/1998](https://www.planalto.gov.br/ccivil_03/leis/l9610.htm), reproduzir uma obra depende de autorização prévia (art. 29), e as exceções de citação e de pequenos trechos (art. 46) são estreitas e não equivalem a uma licença para um banco de questões. Os atos oficiais que a lei exclui da proteção (art. 8º) não incluem provas. **Isto não é parecer jurídico.**

| Fonte | O que foi conferido em 27/12/2026 | O que falta |
| --- | --- | --- |
| Enem (Inep) | O [site do Inep](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos) declara que todo o seu conteúdo está sob Creative Commons Atribuição-SemDerivações 3.0, licença que permite redistribuir, inclusive comercialmente, com atribuição e sem obra derivada. | Confirmar se a licença alcança os cadernos, se separar e reformatar questões conta como derivação e o que fazer com os textos e imagens de terceiros, que não são do Inep para licenciar. |
| Fuvest | O [Guia de Provas](https://www.fuvest.br/wp-content/uploads/fuvest2027-guia-provas.pdf) não traz licença nem regra de reprodução das provas. | **Autorização por escrito** ou parecer jurídico. |
| Unicamp (Comvest) | **Não conferido:** o site oficial não pôde ser lido. | Ler os termos e, na falta de licença, pedir autorização por escrito. |
| Textos e imagens de terceiros dentro das provas | As provas citam obras que não são da banca. | Avaliar por item. |

`[PRECISA ESCLARECER: parecer jurídico sobre o uso das provas num app com plano pago]`

Regra proposta: cada questão e cada tema guarda origem e `licenseStatus` (`pending`, `cleared` ou `denied`), e **só `cleared` é publicado**. Um pedido de remoção é atendido retirando o conteúdo, sem apagar as respostas dos alunos.

## 4. Modelo (SDD)

### 4.1 Prova, questão e gabarito

`ExamId` já é o vestibular (`enem`, `fuvest`...). Uma prova aplicada é um `ExamPaper`.

```ts
export type ContentBlock =
  | { kind: 'text'; text: string }
  | { kind: 'image'; assetId: string; description: string }; // descrição obrigatória

export type ExamPaper = {
  paperId: string;
  exam: ExamId;
  year: number;
  application: string;      // regular, reaplicação...
  stage: string;            // 1º dia, 1ª fase...
  durationMinutes: number;  // vem da carga, nunca do app
  version: number;
};

export type Question = {
  questionId: string;
  paperId: string;
  number: number;
  foreignLanguage: 'en' | 'es' | null;
  area: StudyArea;
  subject: string | null;
  topicId: string | null;   // opcional, de uma lista fechada
  statement: ContentBlock[];
  options: { id: 'A' | 'B' | 'C' | 'D' | 'E'; content: ContentBlock[] }[]; // de 2 a 5
  explanation: ContentBlock[] | null; // opcional, com autor e revisor
};
```

As telas mostram explicação e tema de cada questão, que a prova oficial não traz. Os dois campos são **opcionais**: alguém precisa escrever e revisar, e a tela esconde o que não houver. `[PRECISA ESCLARECER: quem escreve e revisa a explicação e a classificação]`

Um texto-base comum a várias questões é repetido em cada uma, para que cada questão funcione sozinha no treino. Fórmulas entram como texto em notação LaTeX. `[PRECISA ESCLARECER: o app não tem hoje como desenhar fórmulas; escolher entre biblioteca e imagem da fórmula com descrição]`

A descrição de imagem alimenta o leitor de tela e o botão Ouvir, e não pode entregar a resposta.

### 4.2 Tema de redação

```ts
export type EssayTheme = {
  themeId: string;
  exam: ExamId;
  year: number;
  application: string;
  position: number;               // uma prova pode trazer mais de uma proposta
  title: string;
  genre: string;                  // por exemplo, dissertativo-argumentativo
  instructions: ContentBlock[];
  supportTexts: ContentBlock[];   // pode ficar vazio
  sourceUrl: string;              // prova oficial
  version: number;
};
```

O nome é `theme`, e não `prompt`, porque "prompt" já é a instrução enviada à IA (`promptVersion`).

Os textos de apoio costumam ser de terceiros. Quando não estiverem liberados, o tema é publicado sem eles, com o link para a prova oficial. `[PRECISA ESCLARECER: se um tema sem os textos de apoio é aceitável, sobretudo nos vestibulares que exigem o uso deles]`

### 4.3 Versão do gabarito

- O gabarito é uma tabela que só recebe inserções: questão, versão, alternativa correta ou anulação, situação (preliminar ou definitivo), fonte e data.
- A resposta do aluno guarda a alternativa marcada **e a versão do gabarito** usada.
- `[PRECISA ESCLARECER: se um gabarito novo recalcula simulados já concluídos. Proposta: recalcular e avisar no resultado]`

### 4.4 Carga, revisão e publicação

A carga é um comando de operador, sem rota pública. Os arquivos ficam **fora do repositório**, que é público.

| Passo | Efeito |
| --- | --- |
| `content:check` | Valida a pasta (um JSON e as imagens) sem gravar. |
| `content:import` | Grava como `draft`, numa transação. Repetir o mesmo conteúdo não faz nada; alterar uma prova publicada exige versão nova. |
| Revisão | Uma segunda pessoa confere o rascunho contra a prova oficial: texto, ordem das alternativas, imagens e gabarito. |
| `content:publish` | Publica as questões com gabarito, origem, licença `cleared` e revisão registrada, e lista o que ficou de fora e por quê. |
| `content:withdraw` | Tira a prova ou o tema das consultas, preservando as respostas. |

A carga roda em produção, então o comando exige que o operador confirme o nome do banco de destino.

Uma prova incompleta serve ao treino, mas **não é oferecida como simulado**.

As imagens das questões ficam em armazenamento de objetos, em local separado das fotos de redação, com acesso e retenção próprios.

### 4.5 Comandos, consultas e eventos

| Consulta | Rota | Observação |
| --- | --- | --- |
| `GetExamPaperList` | `GET /v1/exam-papers?exam=` | Título, total de questões e duração. |
| `GetExamPaperQuestions` | `GET /v1/exam-papers/{paperId}/questions` | Para o simulado, **sem gabarito**. |
| `GetTopicList` | `GET /v1/topics?exam=&subject=` | Lista para o estudo. |
| `GetPracticeQuestions` | `GET /v1/questions?exam=&topicId=&after=` | Para o treino, **com gabarito e explicação**. |
| `GetEssayThemeList` | `GET /v1/essay-themes?exam=` | Escolha do tema. |
| `GetEssayTheme` | `GET /v1/essay-themes/{themeId}` | Tela de envio. |

O vestibular vai explícito na consulta. O `targetExam` do perfil é só o filtro inicial do app, e o aluno pode treinar outro.

No treino, o gabarito vai junto com a questão porque a tela mostra certo ou errado na hora, o comando só responde `202` e o app funciona sem conexão. No simulado, ele só aparece no resultado.

Os comandos que já existem ganham payload definido:

```ts
export type AnswerQuestionPayload = {
  questionId: string;
  selectedOption: 'A' | 'B' | 'C' | 'D' | 'E';
  answerKeyVersion: number;
};

export type CompleteMockExamPayload = {
  mockExamId: string;                  // UUID gerado no app
  paperId: string;
  foreignLanguage: 'en' | 'es' | null; // escolhida ao começar
  startedAt: string;                   // ISO 8601 em UTC
  finishedAt: string;
  answers: { questionId: string; selectedOption: 'A' | 'B' | 'C' | 'D' | 'E' | null }[];
};
```

Eventos novos, na fila `projections`, levando só o identificador: `ExamPaperPublished`, `ExamPaperWithdrawn`, `EssayThemePublished` e `EssayThemeWithdrawn`. Nenhuma fila nova. O `SubmitEssay` leva o `themeId`; o vestibular sai do próprio tema.

### 4.6 Simulado

- O andamento fica no aparelho até a conclusão: o simulado funciona sem conexão, e só `CompleteMockExam` vai ao servidor.
- O cronômetro é do app e não é prova de tempo. O resultado informa o tempo gasto, sem bloquear quem passou do limite.
- O Worker `mock-exam-processing` corrige pelas versões de gabarito vigentes, grava o resultado e publica `MockExamProcessed`.
- No Enem há questões de inglês e de espanhol com a mesma numeração; o aluno escolhe a língua ao começar. Nenhuma tela faz essa pergunta hoje.

Referências de formato, que a carga confirma prova a prova:

| Prova | Questões | Duração | Fonte |
| --- | --- | --- | --- |
| Enem, 1º dia | 90, com 5 alternativas | 5h30 | [Caderno de 2025](https://download.inep.gov.br/enem/provas_e_gabaritos/2025_PV_impresso_D1_CD1.pdf) |
| Enem, 2º dia | 90 | 5h | [Inep, 2026](https://www.gov.br/inep/pt-br/centrais-de-conteudo/noticias/enem/enem-2026-confira-as-orientacoes-para-o-segundo-dia-de-provas) |
| Fuvest, 1ª fase 2027 | 80, com 5 alternativas | até 5h | [Guia de Provas](https://www.fuvest.br/wp-content/uploads/fuvest2027-guia-provas.pdf) |

As segundas fases são discursivas e ficam fora do simulado objetivo.

### 4.7 Cálculo de nota

| Opção | O que mostra | Limite |
| --- | --- | --- |
| **A. Acertos (recomendada)** | Total e acertos por área, tempo gasto e questões erradas. | Não é nota oficial, mas é exata. |
| B. Escala linear de 0 a 1000 | Acertos convertidos em "pontos". | Enganosa no Enem, que não pontua assim. Não recomendada. |
| C. Estimativa por TRI | Nota por área na escala do Enem. | Exige os parâmetros oficiais de cada item, a implementação do modelo e validação contra resultados conhecidos. Sem isso, **não prometer**. |

`[PRECISA ESCLARECER: se os microdados do Inep trazem os parâmetros dos itens de cada edição e sob que condições de uso]`

As telas de hoje mostram "712 de 1000 pontos estimados" e a variação em relação ao anterior. Com a opção A, mostram acertos.

Questões anuladas: na Fuvest, quem fez a prova recebe o ponto ([guia](https://www.fuvest.br/wp-content/uploads/fuvest2027-guia-provas.pdf)). Para os demais, a proposta é retirar a questão do total e informar no resultado. `[PRECISA ESCLARECER: regra de cada vestibular]`

`GetMockExamResult` devolve: `correct`, `total`, `byArea`, `annulled`, `wrongQuestionIds`, `durationSeconds`, versão do gabarito e `asOf`.

## 5. Modelo de domínio (DDD)

| Contexto | Agregados | Eventos |
| --- | --- | --- |
| Conteúdo | `ExamPaper` (com questões e gabaritos), `EssayTheme` | `ExamPaperPublished`, `ExamPaperWithdrawn`, `EssayThemePublished`, `EssayThemeWithdrawn` |
| Questões (`questions`) | `QuestionAnswer` | `QuestionAnswered` |
| Simulados (`mock-exams`) | `MockExam` | `MockExamCompleted`, `MockExamProcessed` |

Invariantes:

- Só conteúdo publicado aparece em consulta.
- Uma questão publicada tem exatamente uma alternativa correta ou está anulada.
- Um gabarito nunca é alterado; corrige-se com uma versão nova.
- Uma resposta aponta para questão, alternativa e versão do gabarito existentes.
- Um simulado concluído não recebe novas respostas.

| Termo | Significado |
| --- | --- |
| Vestibular (`ExamId`) | O exame: Enem, Fuvest, Unicamp. |
| Prova (`ExamPaper`) | Uma aplicação de um vestibular: ano, aplicação e etapa. |
| Questão | Item objetivo de uma prova. |
| Gabarito | Resposta oficial de uma questão, com versão. |
| Tema (`EssayTheme`) | Proposta de redação de uma prova. |
| Treino | Resolver questões soltas, com correção na hora. |
| Simulado | Resolver uma prova inteira, com tempo e correção no fim. |

## 6. Casos de teste (TDD)

| # | Dado | Quando | Então |
| --- | --- | --- | --- |
| 1 | Questão com licença `pending` | `content:publish` | Fica de fora, com o motivo na saída. |
| 2 | Questão sem explicação nem tema | `content:publish` | É publicada. |
| 3 | Mesma pasta importada duas vezes | `content:import` | A segunda não grava nada. |
| 4 | Prova publicada com questões de fora | Lista de simulados | Não é oferecida como simulado. |
| 5 | Simulado | `GetExamPaperQuestions` | A resposta não contém gabarito nem explicação. |
| 6 | Resposta enviada duas vezes | Mesmo `commandId` | Uma resposta gravada. |
| 7 | `questionId` inexistente ou não publicado | `AnswerQuestion` | `VALIDATION_FAILED`. |
| 8 | Gabarito corrigido depois da resposta | Consulta do resultado | A versão usada continua identificada. |
| 9 | Simulado com questões em branco | Processamento | Contam como erro. |
| 10 | Questão anulada | Processamento | Segue a regra do vestibular e aparece como anulada. |
| 11 | `MockExamCompleted` entregue duas vezes | Worker | Um resultado e um `MockExamProcessed`. |
| 12 | Simulado do Enem com espanhol | Processamento | Corrige as questões em espanhol. |
| 13 | Prova retirada | Consulta e histórico | Some das listas; o resultado antigo continua legível. |

## 7. Perguntas para o produto

Cada uma traz a recomendação.

| # | Pergunta | Recomendação |
| --- | --- | --- |
| 1 | Quem escreve e revisa a explicação e a classificação das questões? | Lançar sem elas e acrescentar aos poucos, com autor e revisor. |
| 2 | Como tratar textos e imagens de terceiros nas provas? | Publicar só o que estiver liberado, item a item. |
| 3 | Pedir autorização por escrito à Fuvest e à Comvest e parecer jurídico sobre o Enem? | Sim, antes da primeira carga. |
| 4 | Qual vestibular e quais anos entram primeiro? | Enem, das edições mais recentes para as antigas. |
| 5 | Mostrar acertos ou uma nota estimada no simulado? | Acertos. |
| 6 | Perguntar a língua estrangeira ao começar o simulado? | Sim. |
| 7 | Gabarito alterado recalcula simulados concluídos? | Sim, informando no resultado. |
| 8 | Quem faz a carga e a revisão do conteúdo? | Duas pessoas diferentes. |
| 9 | Publicar tema sem os textos de apoio, quando não liberados? | Sim, com link para a prova oficial. |
