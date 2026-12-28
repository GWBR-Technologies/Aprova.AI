import type { OptionId } from './get-exam-paper-questions.query.ts';

/**
 * GET /v1/me/question-progress?after=&limit=
 *
 * O texto das questões está no app, então só vão identificadores. O app baixa a lista inteira, em
 * páginas, e com ela monta a fila de revisão e sabe o que já foi respondido.
 */
export type QuestionProgressRequest = {
  after?: string; // nextAfter da página anterior
  limit?: number; // de 1 a 500; padrão 200
};

export type QuestionProgress = {
  questionId: string;
  selectedOption: OptionId; // última resposta, no treino ou num simulado
  answeredAt: string; // ISO 8601 em UTC; o app compara com as respostas que ainda tem só no aparelho
  // null: nunca errou.
  review: {
    dueOn: string | null; // 'AAAA-MM-DD' em America/Sao_Paulo; null: dominada, saiu da fila
    streak: number; // acertos seguidos desde o último erro: 0 a 3
    timesWrong: number;
    lastWrongAt: string; // ISO 8601 em UTC
  } | null;
};

export type QuestionProgressView = {
  items: QuestionProgress[]; // todas as questões respondidas; a ordem não importa
  nextAfter: string | null; // cursor opaco
  asOf: string; // ISO 8601 em UTC
};
