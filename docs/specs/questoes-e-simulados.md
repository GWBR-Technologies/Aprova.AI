# Especificação: questões, temas de redação e simulados

**Estado:** em 27/12/2026 foram **aprovados** o acervo de provas anteriores e as nove decisões do §7. Também foi **aprovado** o armazenamento das imagens das provas (§4.4), com a rota que as serve. Os demais contratos do §4 (tipos, rotas e eventos) continuam **propostos** até entrarem em `contracts/`. Desde 28/12/2026, as **provas do Enem entram como `cleared`** (§3), e a classificação das questões é da equipe (§7). As provas da Fuvest e da Comvest continuam fora.
**Data:** 27/12/2026, atualizada em 28/12/2026.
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

**Enem:** desde 28/12/2026, as provas do Enem entram como `cleared`. A licença é a que o Inep declara no site (tabela acima), e cada questão e tema guarda a prova de origem (`sourceUrl`) e o crédito (`credit`).

As questões com obra de terceiros (tirinha, foto, letra de música, trecho literário) são listadas à parte. Para retirar uma, marca-se `denied` e publica-se uma versão nova da prova. A questão sai do acervo e chega como removida a quem pede as [diferenças](questoes-no-app-e-offline.md), a imagem dela deixa de ser servida e as demais continuam no treino. A prova fica incompleta e **deixa de ser oferecida como simulado** (§4.4). Um aparelho que não se conectar mantém o que veio no pacote; para sair também do pacote, gera-se outro e publica-se uma versão nova do app.

**Atribuição na tela:** a licença pede o [crédito e o link da licença](https://creativecommons.org/licenses/by-nd/3.0/deed.pt). Onde houver questão ou tema do Enem, a tela mostra o crédito, o nome da licença com o link e o link para a prova oficial. **[padrão]:** no simulado em andamento aparecem o crédito e o nome da licença, e os links ficam no começo e no resultado, para não tirar o aluno da prova.

A Fuvest e a Comvest continuam fora.

Regra proposta: cada questão e cada tema guarda origem e `licenseStatus` (`pending`, `cleared` ou `denied`), e **só `cleared` é publicado**. Um pedido de remoção é atendido retirando o conteúdo, sem apagar as respostas dos alunos.

### 3.1 O que os cadernos do Enem mostram

Conferidos os cadernos e gabaritos de 2022 a 2026, uma cor de caderno por dia e por ano, em 27/12/2026.

| Ponto | O que aparece |
| --- | --- |
| Regra de reprodução | O texto extraído dos 20 arquivos não traz aviso de direitos autorais, licença nem regra de reprodução. Avisos que existam só como imagem não foram conferidos. |
| Fontes de terceiros | Cada caderno do 1º dia cita de 46 a 59 endereços ("Disponível em"), e o do 2º dia, de 13 a 21. São menções, e não questões, e não incluem fontes impressas. |
| Duração | 5h30 no 1º dia e 5h no 2º. |
| Língua estrangeira | As questões 1 a 5 têm uma versão em inglês e outra em espanhol. |
| Questões anuladas | Sete, todas no 2º dia: uma em 2022, 2023, 2024 e 2026, e três em 2025. |
| Cor do caderno | Cada gabarito vale para uma cor. A carga deve registrar a cor usada e importar o gabarito da mesma cor. |

Muitas questões dependem de material de terceiros, sobretudo no 1º dia. Cada uma retirada depois (§3) deixa a prova incompleta, que serve ao treino, mas não é oferecida como simulado (§4.4).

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
  questionCount: number;    // questões que o aluno responde; inglês e espanhol têm a mesma numeração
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
  sourceUrl: string;        // prova oficial
  credit: string;           // atribuição que a tela mostra
};
```

As telas mostram explicação e tema de cada questão, que a prova oficial não traz. Os dois campos são **opcionais**: o lançamento sai sem eles, que entram aos poucos, com autor e revisor, e a tela esconde o que não houver (§7).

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
  supportTextsOmitted: boolean;   // a prova tinha textos de apoio que não foram publicados
  sourceUrl: string;              // prova oficial
  credit: string;                 // atribuição que a tela mostra
  version: number;
};
```

O nome é `theme`, e não `prompt`, porque "prompt" já é a instrução enviada à IA (`promptVersion`).

Os textos de apoio costumam ser de terceiros. Quando não estiverem liberados, o tema é publicado sem eles, com o link para a prova oficial (§7). Nos vestibulares que exigem o uso da coletânea, isso precisa ser revisto antes de publicar o primeiro tema.

### 4.3 Versão do gabarito

- O gabarito é uma tabela que só recebe inserções: questão, versão, alternativa correta ou anulação, situação (preliminar ou definitivo), fonte e data.
- A resposta do aluno guarda a alternativa marcada **e a versão do gabarito** usada.
- Um gabarito novo recalcula os simulados já concluídos, e o resultado informa isso (§7).
- Quando a alternativa correta muda ou a questão passa a ser anulada, `content:publish` grava um `MockExamRegradeRequested` para cada simulado concluído da prova, na fila `mock-exam-processing`. O Worker refaz a conta e só grava e publica `MockExamProcessed` se o resultado mudar.
- É um evento próprio, e não um `MockExamCompleted` repetido: a conclusão é um fato que acontece uma vez, e um consumidor futuro, como sequência ou XP, a contaria de novo.
- `MockExamProcessed` pode se repetir para o mesmo simulado. Quem o consome substitui o resultado anterior, sem somar.

### 4.4 Carga, revisão e publicação

A carga é um comando de operador, sem rota pública. Os arquivos ficam **fora do repositório**, que é público.

| Passo | Efeito |
| --- | --- |
| `content:check` | Valida a pasta (um JSON e as imagens) sem gravar. |
| `content:import` | Grava como `draft`, numa transação. Repetir o mesmo conteúdo não faz nada; alterar uma prova publicada exige versão nova. |
| `content:review` | Uma segunda pessoa confere o rascunho contra a prova oficial (texto, ordem das alternativas, imagens e gabarito) e registra a revisão. Exige a mesma pasta importada e recusa quem importou. |
| `content:publish` | Publica as questões com gabarito, origem, licença `cleared` e revisão registrada, e lista o que ficou de fora e por quê. |
| `content:withdraw` | Tira a prova ou o tema das consultas, preservando as respostas. |

A carga roda em produção, então o comando exige que o operador confirme o nome do banco de destino.

Uma prova incompleta serve ao treino, mas **não é oferecida como simulado**.

Cada gabarito vale para um caderno. A prova registra o caderno usado, e uma versão nova precisa usar o mesmo.

#### Imagens das provas

**Aprovado em 27/12/2026:** bucket privado separado, no mesmo provedor das fotos, imagens servidas pela API e a mesma biblioteca de armazenamento. O limite de tamanho continua como proposta, e nada é publicado sem o direito de uso.

Sem armazenamento para as imagens, questão com imagem não é publicada, e **nenhuma prova do Enem fica completa**. Desenho:

- **Onde:** o mesmo provedor das fotos de redação, em um bucket privado separado. A chave é `content/{assetId}`, e o `assetId` é o SHA-256 do arquivo, então o objeto nunca muda e repetir o envio não faz nada.
- **Quando:** `content:publish` envia as imagens dos itens liberados antes de gravar a publicação. Falha no envio cancela a publicação, e um objeto que sobrar não é servido.
- **Como o app lê:** `GET /v1/content-assets/{assetId}`, autenticado. A API lê o objeto e o devolve, só quando ele pertence a um item publicado, com cache longo e privado. Assim a retirada vale na hora no servidor, o endereço não expira para quem está sem conexão e não é preciso biblioteca para assinar a leitura.
- **Sem conexão:** ao abrir o simulado, o app baixa as imagens antes de começar o cronômetro e as guarda até concluir.
- **Limites:** `image/png` ou `image/jpeg`, até 1 MB por arquivo, conferidos no `content:check`. O valor é uma proposta.

Depende da mesma biblioteca de armazenamento da foto (`@aws-sdk/client-s3`). O tráfego passa pela máquina da API; se pesar, a alternativa é assinar o endereço de leitura. A cópia que já está no aparelho não é apagada pela retirada.

### 4.5 Comandos, consultas e eventos

Em 28/12/2026 o produto pediu o texto das questões dentro do app. As consultas de prova, assunto e treino abaixo dão lugar ao pacote descrito em [questões no app e offline](questoes-no-app-e-offline.md).

| Consulta | Rota | Observação |
| --- | --- | --- |
| `GetExamPaperList` | `GET /v1/exam-papers?exam=` | Título, total de questões e duração. |
| `GetExamPaperQuestions` | `GET /v1/exam-papers/{paperId}/questions` | Para o simulado, **sem gabarito**. |
| `GetTopicList` | `GET /v1/topics?exam=&subject=` | Lista para o estudo. |
| `GetPracticeQuestions` | `GET /v1/questions?exam=&area=&topicId=&after=` | Para o treino, **com gabarito e explicação**. Questões anuladas ficam de fora. |
| `GetContentAsset` | `GET /v1/content-assets/{assetId}` | Imagem de uma questão ou tema publicado (§4.4). |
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

Eventos novos, levando só o identificador: `ExamPaperPublished`, `ExamPaperWithdrawn`, `EssayThemePublished` e `EssayThemeWithdrawn`, na fila `projections`, e `MockExamRegradeRequested`, na fila `mock-exam-processing` (§4.3). Nenhuma fila nova. O `SubmitEssay` leva o `themeId`; o vestibular sai do próprio tema.

### 4.6 Simulado

- O andamento fica no aparelho até a conclusão: o simulado funciona sem conexão, e só `CompleteMockExam` vai ao servidor.
- O cronômetro é do app e não é prova de tempo. O resultado informa o tempo gasto, sem bloquear quem passou do limite.
- O Worker `mock-exam-processing` corrige pelas versões de gabarito vigentes, grava o resultado e publica `MockExamProcessed`.
- `CompleteMockExam` aceita uma prova já retirada, porque o aluno pode tê-la feito sem conexão. `AnswerQuestion` recusa questão que não está publicada.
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
| **A. Acertos (escolhida)** | Total e acertos por área, tempo gasto e questões erradas. | Não é nota oficial, mas é exata. |
| B. Escala linear de 0 a 1000 | Acertos convertidos em "pontos". | Enganosa no Enem, que não pontua assim. Não recomendada. |
| C. Estimativa por TRI | Nota por área na escala do Enem. | Exige os parâmetros oficiais de cada item, a implementação do modelo e validação contra resultados conhecidos. Sem isso, **não prometer**. |

`[PRECISA ESCLARECER: se os microdados do Inep trazem os parâmetros dos itens de cada edição e sob que condições de uso]`

As telas de hoje mostram "712 de 1000 pontos estimados" e a variação em relação ao anterior. Com a opção A, mostram acertos.

Questões anuladas: na Fuvest, quem fez a prova recebe o ponto ([guia](https://www.fuvest.br/wp-content/uploads/fuvest2027-guia-provas.pdf)). Para os demais, a proposta é retirar a questão do total e informar no resultado. `[PRECISA ESCLARECER: regra de cada vestibular]`

`GetMockExamResult` devolve o estado, `asOf` e, quando concluído:

| Campo | Conteúdo |
| --- | --- |
| `paper` | Cópia dos dados da prova, sem enunciados, para o resultado continuar legível depois da retirada. |
| `foreignLanguage` | Língua escolhida. |
| `correct`, `total`, `byArea` | Acertos, no total e por área. |
| `annulled` | Questões anuladas. |
| `wrong` | Para cada erro ou questão em branco: número, alternativa marcada, resposta certa e versão do gabarito. O gabarito do simulado só aparece aqui. |
| `durationSeconds` | Tempo medido pelo app. |
| `recalculated` | Verdadeiro quando o gabarito mudou depois da primeira correção. |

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
| 14 | Gabarito corrigido muda um resultado | `content:publish` | `MockExamRegradeRequested`; resultado novo com `recalculated` e um aviso. |
| 15 | Gabarito corrigido não muda o resultado | Worker | Nada é gravado nem avisado. |
| 16 | Quem importou tenta revisar | `content:review` | Recusado. |
| 17 | Imagem de item não publicado ou retirado | `GetContentAsset` | Não é servida. |
| 18 | Simulado feito sem conexão e prova retirada depois | `CompleteMockExam` | Aceito e corrigido. |

## 7. Decisões

De 27/12/2026, com as mudanças de 28/12/2026 indicadas.

| # | Tema | Decisão |
| --- | --- | --- |
| 1 | Explicação e classificação das questões | Lançar sem elas e acrescentar aos poucos, com autor e revisor. |
| 2 | Textos e imagens de terceiros | Publicar só o que estiver liberado, item a item. |
| 3 | Licença das provas | As provas do Enem entram como `cleared` (§3). Fuvest e Comvest continuam fora até haver autorização. |
| 4 | Ordem de entrada | Enem, das edições mais recentes para as antigas. |
| 5 | Resultado do simulado | Acertos, sem nota estimada. |
| 6 | Língua estrangeira | Perguntar ao começar o simulado. |
| 7 | Gabarito alterado | Recalcular os simulados concluídos e informar no resultado. |
| 8 | Carga e revisão | Duas pessoas diferentes. |
| 9 | Tema sem textos de apoio liberados | Publicar com o link para a prova oficial. |
| 10 | Matéria e assunto de cada questão | A equipe classifica, a partir de uma lista fechada, inclusive quando cabe mais de um (28/12/2026). |

Na primeira carga, num banco local, a conferência contra a prova oficial é feita por programa e por leitura de amostra, e o revisor registrado é a equipe. Para publicar em produção, vale a decisão 8.
