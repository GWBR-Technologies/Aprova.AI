import { randomUUID } from 'node:crypto';

import type {
  ContentReadStore,
  EssayThemeViewRow,
  ExamPaperViewRow,
  QuestionViewRow,
} from '../../src/application/ports/content-read-models.port.ts';
import type { EssayThemeRecord } from '../../src/application/ports/essay-theme.port.ts';
import type { ExamPaperRecord, QuestionRecord } from '../../src/application/ports/exam-paper.port.ts';
import type { Tx } from '../../src/application/ports/unit-of-work.port.ts';

import type { OptionId } from '@contracts/queries/get-exam-paper-questions.query.ts';

// Parte do acervo no dublê em memória.

export type ContentState = {
  essayThemes: Map<string, EssayThemeRecord>;
  essayThemeView: Map<string, EssayThemeViewRow>;
  examPapers: Map<string, ExamPaperRecord>;
  questions: Map<string, StoredQuestion>;
  examPaperView: Map<string, ExamPaperViewRow>;
  questionView: Map<string, QuestionViewRow>;
  /** Imagens liberadas, por prova ou tema. */
  assetView: Map<string, string[]>;
};

/** O gabarito vigente é o dos campos da questão; as versões anteriores só valem como existentes. */
export type StoredQuestion = QuestionRecord & { published: boolean };

export const emptyContentState = (): ContentState => ({
  essayThemes: new Map(),
  essayThemeView: new Map(),
  examPapers: new Map(),
  questions: new Map(),
  examPaperView: new Map(),
  questionView: new Map(),
  assetView: new Map(),
});

/** Tema inventado, só para teste: não vem de prova nenhuma. */
export const exampleTheme = (over: Partial<EssayThemeRecord> & { id: string }): EssayThemeRecord => ({
  version: 1,
  exam: 'enem',
  year: 2020,
  application: 'regular',
  position: 1,
  title: 'EXEMPLO: tema inventado para teste',
  genre: 'dissertativo-argumentativo',
  instructions: [{ kind: 'text', text: 'EXEMPLO: instruções inventadas.' }],
  supportTexts: [],
  supportTextsOmitted: false,
  sourceUrl: 'https://exemplo.invalid/prova',
  credit: 'EXEMPLO',
  status: 'published',
  aggregateVersion: 1,
  ...over,
});

/** Prova inventada, só para teste. */
export const examplePaper = (over: Partial<ExamPaperRecord> = {}): ExamPaperRecord => ({
  id: randomUUID(),
  version: 1,
  exam: 'enem',
  year: 2020,
  application: 'regular',
  stage: 'EXEMPLO',
  durationMinutes: 60,
  questionCount: 1,
  complete: true,
  status: 'published',
  aggregateVersion: 1,
  ...over,
});

/** Questão inventada, só para teste; a alternativa certa é a B. */
export const exampleQuestion = (paperId: string, number: number, over: Partial<StoredQuestion> = {}): StoredQuestion => ({
  id: randomUUID(),
  paperId,
  number,
  foreignLanguage: null,
  area: 'humanas',
  subject: null,
  topicId: null,
  topicName: null,
  statement: [{ kind: 'text', text: `EXEMPLO: enunciado ${number}` }],
  options: (['A', 'B', 'C'] satisfies OptionId[]).map((id) => ({ id, content: [{ kind: 'text', text: `EXEMPLO: ${id}` }] })),
  sourceUrl: 'https://exemplo.invalid/prova',
  credit: 'EXEMPLO',
  explanation: null,
  correctOption: 'B',
  answerKeyVersion: 1,
  published: true,
  ...over,
});

/** Grava a prova e devolve as questões, na ordem recebida. */
export function seedPaper(s: ContentState, paper = examplePaper(), questions = [exampleQuestion(paper.id, 1)]) {
  s.examPapers.set(paper.id, paper);
  for (const q of questions) s.questions.set(q.id, q);
  return { paper, questions };
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function bindContent(s: ContentState, now: () => Date): Pick<Tx, 'essayThemes' | 'examPapers' | 'contentReadModels'> {
  const questionsOf = (paperId: string) => [...s.questions.values()].filter((q) => q.paperId === paperId);
  return {
    examPapers: {
      async find(id) {
        return s.examPapers.get(id) ?? null;
      },
      async lockForGrading(id) {
        return s.examPapers.get(id) ?? null;
      },
      async publishedQuestions(paperId) {
        return questionsOf(paperId).filter((q) => q.published);
      },
      async gradableQuestions(paperId) {
        return questionsOf(paperId);
      },
      async lockAnswered(questionIds) {
        return questionIds.flatMap((id) => {
          const question = s.questions.get(id);
          const paper = question && s.examPapers.get(question.paperId);
          if (!question || !paper) return [];
          const { area, subject, correctOption, answerKeyVersion } = question;
          return [{ id, exam: paper.exam, area, subject, correctOption, answerKeyVersion }];
        });
      },
      async answerableOptions(questionId, answerKeyVersion) {
        const question = s.questions.get(questionId);
        if (!question?.published || answerKeyVersion > question.answerKeyVersion) return null;
        return s.examPapers.get(question.paperId)?.status === 'published' ? question.options.map((o) => o.id) : null;
      },
    },
    essayThemes: {
      async findPublished(id) {
        const theme = s.essayThemes.get(id);
        return theme?.status === 'published' ? theme : null;
      },
      async find(id) {
        return s.essayThemes.get(id) ?? null;
      },
    },
    contentReadModels: {
      async upsertEssayThemeView(theme, assetIds) {
        if ((s.essayThemeView.get(theme.id)?.aggregateVersion ?? 0) >= theme.aggregateVersion) return false;
        s.essayThemeView.set(theme.id, { ...theme, asOf: now() });
        s.assetView.set(theme.id, assetIds);
        return true;
      },
      async replaceExamPaperView(paper, questions, assetIds) {
        if ((s.examPaperView.get(paper.id)?.aggregateVersion ?? 0) >= paper.aggregateVersion) return false;
        s.examPaperView.set(paper.id, { ...paper, asOf: now() });
        for (const q of [...s.questionView.values()]) if (q.paperId === paper.id) s.questionView.delete(q.id);
        for (const q of questions) s.questionView.set(q.id, { ...q, asOf: now() });
        s.assetView.set(paper.id, assetIds);
        return true;
      },
    },
  };
}

export const contentReadStoreOf = (state: () => ContentState): ContentReadStore => ({
  async essayThemes(exam) {
    return [...state().essayThemeView.values()]
      .filter((t) => t.exam === exam && t.status === 'published')
      .sort((a, b) => b.year - a.year || a.application.localeCompare(b.application) || a.position - b.position);
  },
  async essayTheme(id) {
    const theme = state().essayThemeView.get(id);
    return theme?.status === 'published' ? theme : null;
  },
  async examPapers(exam) {
    return [...state().examPaperView.values()]
      .filter((p) => p.exam === exam && p.status === 'published' && p.complete)
      .sort((a, b) => b.year - a.year || byText(a.application, b.application) || byText(a.stage, b.stage));
  },
  async examPaper(id) {
    const paper = state().examPaperView.get(id);
    return paper?.status === 'published' && paper.complete ? paper : null;
  },
  async paperQuestions(paperId) {
    return sortedQuestions(state()).filter((q) => q.paperId === paperId);
  },
  async practiceQuestions({ exam, area, topicId, after, limit }) {
    return sortedQuestions(state())
      .filter((q) => q.exam === exam && q.correctOption !== null)
      .filter((q) => (area === null || q.area === area) && (topicId === null || q.topicId === topicId))
      .filter((q) => after === null || q.sortKey > after)
      .slice(0, limit);
  },
  async topics(exam, subject) {
    const rows = sortedQuestions(state())
      .filter((q) => q.exam === exam && q.correctOption !== null && (subject === null || q.subject === subject))
      .flatMap(({ topicId, subject: s, topicName: name, asOf }) => (topicId && s && name ? [{ topicId, subject: s, name, asOf }] : []));
    return [...new Map(rows.map((r) => [r.topicId, r])).values()].sort((a, b) => byText(a.subject, b.subject) || byText(a.name, b.name));
  },
  async isAssetPublished(assetId) {
    return [...state().assetView.values()].some((ids) => ids.includes(assetId));
  },
});

const sortedQuestions = (s: ContentState) => [...s.questionView.values()].sort((a, b) => byText(a.sortKey, b.sortKey));
