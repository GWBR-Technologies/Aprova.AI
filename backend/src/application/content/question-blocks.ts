import type { ContentBlock, Question } from '@contracts/queries/get-exam-paper-questions.query.ts';

/** Todos os blocos de uma questão, inclusive os da explicação. */
export const questionBlocks = (q: Pick<Question, 'statement' | 'options'>, explanation: ContentBlock[] | null): ContentBlock[] => [
  ...q.statement,
  ...q.options.flatMap((o) => o.content),
  ...(explanation ?? []),
];
