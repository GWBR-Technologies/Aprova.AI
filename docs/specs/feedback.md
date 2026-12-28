# Especificação: relato de problemas (feedback)

**Estado:** pedido do produto de 28/12/2026: um botão envia o relato do aluno, e a equipe consulta os relatos por uma API. O desenho é proposto, e as regras marcadas com **[padrão]** esperam aprovação.
**Data:** 28/12/2026.
**Documentos relacionados:** [questões no app e offline](questoes-no-app-e-offline.md) e [privacidade](privacidade-e-exclusao-de-conta.md).

## 1. Objetivo e escopo

Deixar o aluno avisar que uma questão está errada, ou contar outro problema, e dar à equipe o que precisa para achar e corrigir. Fora do escopo: resposta ao aluno, anexos, tela de administração e marcação de relato resolvido.

## 2. Regras [padrão]

| Regra | Definição |
| --- | --- |
| Onde fica o botão | Na questão (treino, revisão e resultado do simulado) e em Configurações, para um relato geral. Não aparece durante o simulado. |
| Motivos | Gabarito, texto, imagem, matéria ou assunto, outro. |
| Relato geral | Sem questão: o motivo é "outro". |
| Texto livre | Até 500 caracteres. Opcional, menos em "outro". A tela pede para não escrever dados pessoais. |
| Sem conexão | O relato fica no outbox e segue quando a conexão voltar. |
| Confirmação | "Recebemos" só depois do `202`. Antes disso, "Será enviado quando houver conexão". |
| Limite | 20 relatos por aluno em 24 horas. |
| Guarda | 12 meses a partir do recebimento. |
| Exclusão de conta | Apaga os relatos do aluno. |

## 3. Comando (SDD)

`SubmitFeedback`, `POST /v1/commands/submit-feedback`, responde `202`. Não publica evento, porque nada o consome.

```ts
export type SubmitFeedbackPayload = {
  reason: 'answer_key' | 'text' | 'image' | 'subject' | 'other';
  message: string | null;
  question: { questionId: string; answerKeyVersion: number; selectedOption: OptionId | null } | null;
  context: {
    screen: 'practice' | 'review' | 'mock_result' | 'settings';
    contentRevision: number;   // revisão do acervo no aparelho
    appVersion: string;
    platform: 'ios' | 'android';
    osVersion: string;
  };
};
```

| Situação | Resposta |
| --- | --- |
| Formato inválido, texto longo demais, "outro" sem texto ou relato geral com outro motivo | `400` `VALIDATION_FAILED` |
| Acima do limite | `429` `RATE_LIMITED`, com `{ dailyLimit }`; o outbox tenta de novo depois |
| Questão retirada, ou que o servidor não conhece | Aceito. Um relato não se perde porque o acervo mudou. |

O mesmo `commandId` não grava duas vezes.

## 4. Consulta da equipe

`GetTeamFeedback`, `GET /v1/team/feedback?since=&until=&reason=&questionId=&after=&limit=`. Devolve do mais recente para o mais antigo, 50 por página (até 200), sem identificador do aluno. Cada item traz o relato, o contexto e, quando a questão é conhecida, onde achá-la: vestibular, ano, etapa, número e língua.

O mesmo existe no terminal (`feedback:list`, com os mesmos filtros), para quem tem acesso ao servidor.

### 4.1 Quem acessa

| Ponto | Regra |
| --- | --- |
| Credencial | Uma chave por pessoa ou sistema, de 32 bytes aleatórios, no cabeçalho `Authorization: Bearer`. |
| No servidor | A variável `TEAM_API_KEYS`, com pares `nome:sha256-da-chave` separados por vírgula. A chave em si não fica no servidor. |
| Sem variável | A rota responde `404`. |
| Aluno | O token do app não vale: a rota fica fora do grupo autenticado dos alunos e responde `401`. |
| Registro | Cada acesso grava o nome da chave, o horário e os filtros. Nunca a chave. |
| Limite | 30 requisições por minuto. |

**Trocar uma chave:** gerar a nova (`openssl rand -base64 32`), acrescentar o hash dela à variável, reiniciar a API, passar a usar a nova e retirar o hash antigo, reiniciando de novo. Se vazar, retirar o hash na hora. Trocar uma vez por ano **[padrão]**.

A comparação é feita entre os hashes, em tempo constante. A rota só existe por HTTPS.

## 5. Dados e privacidade

- Tabela nova `write.feedback`, com o `userId`, que entra em `write.erase_account` e na limpeza periódica do relay.
- A consulta lê o write store, como exceção à regra do CQRS, porque não há evento nem projeção.
- O texto livre pode conter qualquer coisa: **nunca vai para os logs**.
- O relato entra no inventário de dados e, quando os formulários das lojas forem preenchidos, como conteúdo gerado pelo usuário.

## 6. Modelo de domínio (DDD)

**Contexto:** relato (`feedback`), separado do conteúdo: ele aponta para uma questão, mas não depende dela.

| Objeto | Regras |
| --- | --- |
| `Feedback` | Criado uma vez e nunca editado. Some por exclusão de conta ou pelo fim do prazo. |
| `TeamKey` | Nome e hash. Não é usuário do app. |

| Termo | Significado |
| --- | --- |
| Relato | Aviso enviado por um aluno. |
| Equipe | Quem mantém o app e consulta os relatos. |

## 7. Casos de teste (TDD)

| # | Dado | Quando | Então |
| --- | --- | --- | --- |
| 1 | Relato de gabarito sem texto | Envio | `202`. |
| 2 | "Outro" sem texto | Envio | `400`. |
| 3 | Texto com 501 caracteres | Envio | `400`. |
| 4 | Mesmo `commandId` duas vezes | Envio | Um relato. |
| 5 | 20 relatos em 24 horas | Mais um | `429`; depois de abrir vaga, aceito. |
| 6 | Sem conexão | Enviar pelo app | Fica no outbox; segue depois. |
| 7 | Questão retirada | Envio | Aceito. |
| 8 | Sem `TEAM_API_KEYS` | Consulta | `404`. |
| 9 | Token de aluno, chave errada ou sem cabeçalho | Consulta | `401`. |
| 10 | Duas chaves configuradas | Consulta com cada uma | As duas funcionam. |
| 11 | Filtro por questão e data, com mais de uma página | Consulta | Só os pedidos, sem repetir nem pular. |
| 12 | Qualquer relato | Resposta da consulta | Sem identificador do aluno. |
| 13 | Conta excluída | Banco | Nenhum relato dela. |
| 14 | Relato com 12 meses e um dia | Limpeza | Apagado. |
| 15 | Envio e consulta | Logs | Sem o texto do relato nem a chave. |

## 8. O que aprovar

| Pergunta | Recomendação |
| --- | --- |
| Botão na questão e em Configurações? | Sim. |
| Limite de 20 por dia e guarda de 12 meses? | Sim. |
| Excluir a conta apaga os relatos, em vez de só desligá-los do aluno? | Sim: é o que já foi aprovado para os dados do aluno. |
| Acesso por chave de equipe, uma por pessoa? | Sim. |
