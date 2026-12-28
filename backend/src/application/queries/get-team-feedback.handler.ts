import type { FeedbackCursor, FeedbackReader } from '../ports/feedback.port.ts';

import type { TeamFeedbackRequest, TeamFeedbackView } from '@contracts/queries/get-team-feedback.query.ts';

const DEFAULT_LIMIT = 50;

type Deps = { feedback: FeedbackReader; now: () => Date };

const cursorOf = ({ receivedAt, id }: FeedbackCursor) => `${receivedAt.getTime()}_${id}`;

function parseCursor(cursor: string): FeedbackCursor {
  const [receivedAt, id = ''] = cursor.split('_');
  return { receivedAt: new Date(Number(receivedAt)), id };
}

/** Relatos para a equipe. Lê o write store: não há evento nem projeção que os leve ao read store (§14 do guia). */
export function makeGetTeamFeedbackHandler(deps: Deps) {
  return async ({ since, until, after, limit = DEFAULT_LIMIT, ...filter }: TeamFeedbackRequest): Promise<TeamFeedbackView> => {
    const found = await deps.feedback.list({
      ...filter,
      since: since === undefined ? undefined : new Date(since),
      until: until === undefined ? undefined : new Date(until),
      after: after === undefined ? undefined : parseCursor(after),
      limit: limit + 1, // o excedente só diz se há outra página
    });
    const items = found.slice(0, limit);
    const last = items.at(-1);
    return {
      items,
      nextAfter: last && found.length > limit ? cursorOf({ receivedAt: new Date(last.receivedAt), id: last.feedbackId }) : null,
      asOf: deps.now().toISOString(),
    };
  };
}
