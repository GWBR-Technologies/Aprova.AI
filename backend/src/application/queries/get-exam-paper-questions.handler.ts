import { NotFound } from '../errors.ts';
import type { ContentReadStore, QuestionViewRow } from '../ports/content-read-models.port.ts';
import { toExamPaper } from './get-exam-paper-list.handler.ts';

import type { ExamPaperQuestionsView, Question } from '@contracts/queries/get-exam-paper-questions.query.ts';

/** Montada campo a campo: gabarito e explicação não podem sair na consulta do simulado. */
export function toQuestion(row: QuestionViewRow): Question {
  return {
    questionId: row.id,
    paperId: row.paperId,
    number: row.number,
    foreignLanguage: row.foreignLanguage,
    area: row.area,
    subject: row.subject,
    topicId: row.topicId,
    statement: row.statement,
    options: row.options,
    sourceUrl: row.sourceUrl,
    credit: row.credit,
  };
}

export function makeGetExamPaperQuestionsHandler(deps: { reads: ContentReadStore }) {
  return async (paperId: string): Promise<ExamPaperQuestionsView> => {
    const paper = await deps.reads.examPaper(paperId);
    if (!paper) throw new NotFound();
    const questions = await deps.reads.paperQuestions(paperId);
    return { paper: toExamPaper(paper), questions: questions.map(toQuestion), asOf: paper.asOf.toISOString() };
  };
}
