import type { ExamId, StudyArea } from './get-study-profile.query.ts';

/**
 * Texto corrido, ou imagem com descrição para o leitor de tela e o botão Ouvir. Fórmulas são imagens.
 * A imagem vem de `GET /v1/content-assets/{assetId}`, com o token de acesso: PNG ou JPEG de até 1 MB.
 */
export type ContentBlock =
  | { kind: 'text'; text: string }
  | { kind: 'image'; assetId: string; description: string }; // assetId: SHA-256 do arquivo, em hexadecimal

export type OptionId = 'A' | 'B' | 'C' | 'D' | 'E';

export type ForeignLanguage = 'en' | 'es';

/** Uma prova aplicada, como "Enem 2022, regular, 1º dia". `ExamId` é o vestibular. */
export type ExamPaper = {
  paperId: string;
  exam: ExamId;
  year: number;
  application: string; // regular, reaplicação...
  stage: string; // 1º dia, 1ª fase...
  durationMinutes: number;
  questionCount: number; // questões que o aluno responde; as de inglês e espanhol têm a mesma numeração
  version: number; // versão do conteúdo publicado
};

export type Question = {
  questionId: string;
  paperId: string;
  number: number;
  foreignLanguage: ForeignLanguage | null; // null: vale para todos
  area: StudyArea;
  subject: string | null;
  topicId: string | null;
  statement: ContentBlock[];
  options: { id: OptionId; content: ContentBlock[] }[]; // de 2 a 5
  sourceUrl: string; // prova oficial
  credit: string; // atribuição que a tela precisa mostrar
};

/** Prova completa, para o simulado: não traz gabarito nem explicação. */
export type ExamPaperQuestionsView = {
  paper: ExamPaper;
  questions: Question[]; // por número; traz as duas línguas, e o app mostra a que o aluno escolheu
  asOf: string; // ISO 8601 em UTC
};
