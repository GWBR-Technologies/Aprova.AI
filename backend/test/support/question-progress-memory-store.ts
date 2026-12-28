import type { QuestionProgressReadStore, QuestionProgressRow } from '../../src/application/ports/question-progress.port.ts';
import type { MockExamRecord, QuestionAnswerRecord } from '../../src/application/ports/study-records.port.ts';
import type { Tx } from '../../src/application/ports/unit-of-work.port.ts';
import type { ContentState } from './content-memory-store.ts';

import type { CompleteMockExamPayload } from '@contracts/commands/complete-mock-exam.command.ts';

// Respostas e estado das questões respondidas, no dublê em memória.

export type QuestionProgressState = Map<string, QuestionProgressRow & { userId: string; asOf: Date }>;

type Sources = {
  questionAnswers: QuestionAnswerRecord[];
  mockExams: Map<string, MockExamRecord & { payload: CompleteMockExamPayload }>;
  content: ContentState;
  questionProgress: QuestionProgressState;
};

export function bindQuestionProgress(s: Sources, now: () => Date): Pick<Tx, 'answerHistory' | 'questionProgress'> {
  const answersOf = ({ id, userId, status, payload, createdAt }: MockExamRecord & { payload: CompleteMockExamPayload }) =>
    status !== 'completed'
      ? []
      : payload.answers.flatMap(({ questionId, selectedOption }) =>
          selectedOption === null
            ? []
            : [{ id, userId, questionId, selectedOption, answeredAt: new Date(Math.min(Date.parse(payload.finishedAt), createdAt.getTime())) }],
        );
  const all = () => [...s.questionAnswers, ...[...s.mockExams.values()].flatMap(answersOf)];

  return {
    answerHistory: {
      async lock() {},
      async ofPracticeAnswer(answerId) {
        const answer = s.questionAnswers.find((a) => a.id === answerId);
        return answer ? { userId: answer.userId, questionIds: [answer.questionId] } : null;
      },
      async ofMockExam(mockExamId) {
        const exam = s.mockExams.get(mockExamId);
        return exam ? { userId: exam.userId, questionIds: answersOf(exam).map((a) => a.questionId) } : null;
      },
      async answers(userId, questionIds) {
        return all()
          .filter((a) => a.userId === userId && (questionIds === null || questionIds.includes(a.questionId)))
          .sort((a, b) => a.answeredAt.getTime() - b.answeredAt.getTime() || (a.id < b.id ? -1 : 1));
      },
      async respondents(after, limit) {
        return [...new Set(all().map((a) => a.userId))].sort().filter((id) => after === null || id > after).slice(0, limit);
      },
    },
    questionProgress: {
      async replace(userId, questionIds, rows) {
        for (const [key, row] of s.questionProgress) {
          if (row.userId === userId && (questionIds === null || questionIds.includes(row.questionId))) s.questionProgress.delete(key);
        }
        for (const row of rows) s.questionProgress.set(`${userId}|${row.questionId}`, { ...row, userId, asOf: now() });
      },
      async syncSubjects(paperId) {
        for (const row of s.questionProgress.values()) {
          const question = s.content.questionView.get(row.questionId);
          if (question?.paperId === paperId) Object.assign(row, { area: question.area, subject: question.subject });
        }
      },
      async outdated(paperId, limit) {
        const rows = [...s.questionProgress.values()].filter((row) => {
          const question = s.content.questionView.get(row.questionId);
          return question?.paperId === paperId && row.answerKeyVersion < question.answerKeyVersion;
        });
        const users = [...new Set(rows.map((r) => r.userId))].slice(0, limit);
        return users.map((userId) => ({ userId, questionIds: rows.filter((r) => r.userId === userId).map((r) => r.questionId) }));
      },
    },
  };
}

export const questionProgressReadStoreOf = (state: () => QuestionProgressState): QuestionProgressReadStore => ({
  async answered(userId, { after, limit }) {
    return [...state().values()]
      .filter((r) => r.userId === userId && (after === null || r.questionId > after))
      .sort((a, b) => (a.questionId < b.questionId ? -1 : 1))
      .slice(0, limit);
  },
});
