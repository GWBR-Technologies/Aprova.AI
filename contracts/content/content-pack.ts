import type { ContentBlock, ExamPaper, OptionId, Question } from '../queries/get-exam-paper-questions.query.ts';

/** Versão do formato. O app ignora um pacote ou uma diferença de versão que não conhece. */
export type ContentSchemaVersion = 1;

export type PackPaper = ExamPaper & {
  mockExam: boolean; // prova completa: pode ser feita como simulado
  requiresConnection: boolean; // alguma questão tem imagem: o simulado só começa com internet
};

export type PackQuestion = Question & {
  correctOption: OptionId | null; // null: anulada; fica fora do treino e continua no simulado
  answerKeyVersion: number;
  explanation: ContentBlock[] | null;
  requiresConnection: boolean; // imagem no enunciado ou nas alternativas: some sem internet
};

export type PackTopic = { topicId: string; subject: string; name: string };

/** O arquivo que entra no build. Um pacote vazio é válido. */
export type ContentPack = {
  schemaVersion: ContentSchemaVersion;
  revision: number; // revisão do acervo publicado; 0 no pacote vazio
  generatedAt: string; // ISO 8601 em UTC
  papers: PackPaper[];
  questions: PackQuestion[];
  topics: PackTopic[];
};
