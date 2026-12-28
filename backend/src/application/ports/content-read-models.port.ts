import type { EssayThemeRecord } from './essay-theme.port.ts';
import type { ExamPaperRecord, QuestionRecord } from './exam-paper.port.ts';

import type { ExamId, StudyArea } from '@contracts/queries/get-study-profile.query.ts';

export type EssayThemeViewRow = EssayThemeRecord & { asOf: Date };
export type ExamPaperViewRow = ExamPaperRecord & { asOf: Date };
/** `sortKey` é a ordem do treino e o cursor da paginação. */
export type ProjectedQuestion = QuestionRecord & {
  exam: ExamId;
  year: number;
  stage: string;
  sortKey: string;
  requiresConnection: boolean; // imagem no enunciado ou nas alternativas
};
export type QuestionViewRow = ProjectedQuestion & { asOf: Date };
export type TopicRow = { topicId: string; subject: string; name: string; asOf: Date };

export type PracticeFilter = { exam: ExamId; area: StudyArea | null; topicId: string | null; after: string | null; limit: number };

/** Só aplica quando a versão do agregado é maior que a já projetada. `assetIds` são as imagens que o item passa a liberar. */
export interface ContentReadModelWriter {
  upsertEssayThemeView(theme: EssayThemeRecord, assetIds: string[]): Promise<boolean>;
  /**
   * Troca a prova e todas as questões dela de uma vez e avança a revisão do acervo. Só recebe a revisão nova
   * o que mudou; a questão que saiu fica registrada como retirada.
   */
  replaceExamPaperView(paper: ExamPaperRecord, questions: ProjectedQuestion[], assetIds: string[]): Promise<boolean>;
}

/** Leitura do acervo; devolve só o que está publicado. */
export interface ContentReadStore {
  essayThemes(exam: ExamId): Promise<EssayThemeViewRow[]>;
  essayTheme(id: string): Promise<EssayThemeViewRow | null>;
  /** Só provas completas, da mais recente para a mais antiga. */
  examPapers(exam: ExamId): Promise<ExamPaperViewRow[]>;
  /** null também para prova incompleta, que serve só ao treino. */
  examPaper(id: string): Promise<ExamPaperViewRow | null>;
  /** Por número e, no mesmo número, por língua. */
  paperQuestions(paperId: string): Promise<QuestionViewRow[]>;
  /** Sem as anuladas, por `sortKey`. */
  practiceQuestions(filter: PracticeFilter): Promise<QuestionViewRow[]>;
  /** Temas de estudo com alguma questão disponível para treino, por matéria e nome. */
  topics(exam: ExamId, subject: string | null): Promise<TopicRow[]>;
  /** Se a imagem pertence a alguma prova ou algum tema publicado. */
  isAssetPublished(assetId: string): Promise<boolean>;
}
