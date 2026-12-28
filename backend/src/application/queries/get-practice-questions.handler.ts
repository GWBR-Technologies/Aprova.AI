import type { ContentReadStore } from '../ports/content-read-models.port.ts';
import { toQuestion } from './get-exam-paper-questions.handler.ts';
import { latestAsOf } from './latest-as-of.ts';

import type { PracticeQuestionsRequest, PracticeQuestionsView } from '@contracts/queries/get-practice-questions.query.ts';

const DEFAULT_LIMIT = 20;

export function makeGetPracticeQuestionsHandler(deps: { reads: ContentReadStore; now: () => Date }) {
  return async (request: PracticeQuestionsRequest): Promise<PracticeQuestionsView> => {
    const limit = request.limit ?? DEFAULT_LIMIT;
    const rows = await deps.reads.practiceQuestions({
      exam: request.exam,
      area: request.area ?? null,
      topicId: request.topicId ?? null,
      after: request.after ?? null,
      limit,
    });
    return {
      items: rows.flatMap((row) => {
        const { correctOption, answerKeyVersion, explanation, year, stage } = row;
        // A leitura já deixa as anuladas de fora; a condição só estreita o tipo.
        return correctOption === null ? [] : [{ ...toQuestion(row), year, stage, correctOption, answerKeyVersion, explanation }];
      }),
      nextAfter: rows.length === limit ? (rows.at(-1)?.sortKey ?? null) : null,
      asOf: latestAsOf(rows, deps.now()),
    };
  };
}
