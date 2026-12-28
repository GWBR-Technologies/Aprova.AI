import type { QuestionProgressReadStore } from '../ports/question-progress.port.ts';
import { latestAsOf } from './latest-as-of.ts';

import type { QuestionProgressRequest, QuestionProgressView } from '@contracts/queries/get-question-progress.query.ts';

const DEFAULT_LIMIT = 200;

export function makeGetQuestionProgressHandler(deps: { reads: QuestionProgressReadStore; now: () => Date }) {
  return async (userId: string, { after, limit = DEFAULT_LIMIT }: QuestionProgressRequest): Promise<QuestionProgressView> => {
    const rows = await deps.reads.answered(userId, { after: after ?? null, limit });
    return {
      items: rows.map(({ questionId, selectedOption, answeredAt, dueOn, streak, timesWrong, lastWrongAt }) => ({
        questionId,
        selectedOption,
        answeredAt: answeredAt.toISOString(),
        review: lastWrongAt && { dueOn, streak, timesWrong, lastWrongAt: lastWrongAt.toISOString() },
      })),
      nextAfter: rows.length === limit ? (rows.at(-1)?.questionId ?? null) : null,
      asOf: latestAsOf(rows, deps.now()),
    };
  };
}
