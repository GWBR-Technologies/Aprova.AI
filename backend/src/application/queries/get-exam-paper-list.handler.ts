import type { ContentReadStore } from '../ports/content-read-models.port.ts';
import type { ExamPaperRecord } from '../ports/exam-paper.port.ts';
import { latestAsOf } from './latest-as-of.ts';

import type { ExamPaperListView } from '@contracts/queries/get-exam-paper-list.query.ts';
import type { ExamPaper } from '@contracts/queries/get-exam-paper-questions.query.ts';
import type { ExamId } from '@contracts/queries/get-study-profile.query.ts';

export function toExamPaper(paper: ExamPaperRecord): ExamPaper {
  return {
    paperId: paper.id,
    exam: paper.exam,
    year: paper.year,
    application: paper.application,
    stage: paper.stage,
    durationMinutes: paper.durationMinutes,
    questionCount: paper.questionCount,
    version: paper.version,
  };
}

export function makeGetExamPaperListHandler(deps: { reads: ContentReadStore; now: () => Date }) {
  return async (exam: ExamId): Promise<ExamPaperListView> => {
    const rows = await deps.reads.examPapers(exam);
    return { items: rows.map(toExamPaper), asOf: latestAsOf(rows, deps.now()) };
  };
}
