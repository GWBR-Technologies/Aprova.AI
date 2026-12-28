import type { ContentReadStore } from '../ports/content-read-models.port.ts';
import { latestAsOf } from './latest-as-of.ts';

import type { ExamId } from '@contracts/queries/get-study-profile.query.ts';
import type { TopicListView } from '@contracts/queries/get-topic-list.query.ts';

export function makeGetTopicListHandler(deps: { reads: ContentReadStore; now: () => Date }) {
  return async (request: { exam: ExamId; subject?: string }): Promise<TopicListView> => {
    const rows = await deps.reads.topics(request.exam, request.subject ?? null);
    return { items: rows.map(({ topicId, subject, name }) => ({ topicId, subject, name })), asOf: latestAsOf(rows, deps.now()) };
  };
}
