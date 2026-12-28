import type { EssayThemeRecord } from './essay-theme.port.ts';
import type { ExamPaperRecord } from './exam-paper.port.ts';
import type { OutboxRepository } from './outbox.port.ts';

import type { ContentBlock, ForeignLanguage, OptionId, Question } from '@contracts/queries/get-exam-paper-questions.query.ts';
import type { ExamId, StudyArea } from '@contracts/queries/get-study-profile.query.ts';

// Carga do acervo, feita por operador na linha de comando. Fica fora de `Tx` para que a API e os
// Workers não tenham como alterar o conteúdo publicado.

export type LicenseStatus = 'pending' | 'cleared' | 'denied';

export type DraftAnswerKey = {
  correctOption: OptionId | null; // nulo: questão anulada
  officialStatus: 'preliminary' | 'final';
  sourceUrl: string;
};

export type DraftQuestion = {
  number: number;
  foreignLanguage: ForeignLanguage | null;
  area: StudyArea;
  subject: string | null;
  topic: string | null; // nome de um tema da lista fechada, na matéria acima
  statement: ContentBlock[];
  options: Question['options'];
  explanation: { author: string; reviewer: string; content: ContentBlock[] } | null;
  sourceUrl: string;
  credit: string;
  licenseStatus: LicenseStatus;
  answerKey: DraftAnswerKey | null;
};

type DraftHeader = {
  slug: string; // identifica a prova ou o tema entre cargas
  contentVersion: number;
  exam: ExamId;
  year: number;
  application: string;
};

export type ExamPaperDraft = DraftHeader & {
  kind: 'exam-paper';
  stage: string;
  booklet: string; // caderno de origem: a ordem das questões muda entre eles
  durationMinutes: number;
  questionCount: number; // questões que o aluno responde
  foreignLanguages: ForeignLanguage[];
  retrievedAt: string; // AAAA-MM-DD
  questions: DraftQuestion[];
};

export type EssayThemeDraft = DraftHeader & {
  kind: 'essay-theme';
  position: number;
  title: string;
  genre: string;
  instructions: ContentBlock[];
  supportTexts: { licenseStatus: LicenseStatus; content: ContentBlock[] }[];
  sourceUrl: string;
  credit: string;
  licenseStatus: LicenseStatus; // do título e das instruções
};

export type ContentDraft = ExamPaperDraft | EssayThemeDraft;

/** Conteúdo já validado; `hash` muda com qualquer alteração, inclusive nas imagens. `images` é por `assetId`. */
export type LoadedContent = { draft: ContentDraft; hash: string; images: ReadonlyMap<string, Uint8Array> };

export type StoredDraft = {
  content: ContentDraft;
  contentHash: string;
  importedBy: string;
  reviewedBy: string | null;
  publishedAt: Date | null;
};

export interface ContentDraftRepository {
  /** Bloqueia o rascunho até o fim da transação. */
  lock(slug: string): Promise<StoredDraft | null>;
  /** Substitui o rascunho anterior e apaga a revisão dele. */
  save(loaded: LoadedContent, importedBy: string, at: Date): Promise<void>;
  markReviewed(slug: string, by: string, at: Date): Promise<void>;
  markPublished(slug: string, at: Date): Promise<void>;
}

type Saved = { id: string; aggregateVersion: number };
export type PaperToPublish = Omit<ExamPaperRecord, 'id' | 'status' | 'aggregateVersion'> & { booklet: string; retrievedAt: Date };
export type QuestionToPublish = DraftQuestion & { answerKey: DraftAnswerKey; topicId: string | null };

export type StudyTopic = { subject: string; name: string };

export interface ContentLibrary {
  /** Devolve quantos ainda não existiam. */
  addTopics(topics: StudyTopic[]): Promise<number>;
  topicId(subject: string, name: string): Promise<string | null>;
  /** Caderno da prova que já existe com a mesma identidade. */
  bookletOf(paper: ExamPaperDraft): Promise<string | null>;
  savePaper(paper: PaperToPublish, at: Date): Promise<Saved>;
  /** Tira da prova as questões que não vierem. Devolve se alguma resposta certa mudou. */
  replaceQuestions(paperId: string, questions: QuestionToPublish[], at: Date): Promise<{ correctOptionChanged: boolean }>;
  saveTheme(theme: Omit<EssayThemeRecord, 'id' | 'status' | 'aggregateVersion'>, at: Date): Promise<Saved>;
  /** null quando não há nada publicado com essa identidade. */
  withdraw(content: ContentDraft, at: Date): Promise<Saved | null>;
  completedMockExams(paperId: string): Promise<{ id: string; userId: string; version: number }[]>;
}

export type ContentAdminTx = { drafts: ContentDraftRepository; library: ContentLibrary; outbox: OutboxRepository };

export interface ContentAdminUnitOfWork {
  /** Confirma se `work` terminar; qualquer erro lançado desfaz tudo. */
  run<T>(work: (tx: ContentAdminTx) => Promise<T>): Promise<T>;
}
