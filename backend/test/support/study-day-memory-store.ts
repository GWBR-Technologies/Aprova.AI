import type { StudyDayReadStore, StudyFact } from '../../src/application/ports/study-day.port.ts';
import type { FocusSessionRecord, MockExamRecord, QuestionAnswerRecord } from '../../src/application/ports/study-records.port.ts';
import type { Tx } from '../../src/application/ports/unit-of-work.port.ts';
import { localDay } from '../../src/domain/study/local-day.ts';
import type { StudyDay } from '../../src/domain/study/study-streak.ts';

import type { CompleteMockExamPayload } from '@contracts/commands/complete-mock-exam.command.ts';

// Dias de estudo no dublê em memória.

export type StudyDayState = Map<string, StudyDay & { userId: string; asOf: Date }>;

type Sources = {
  questionAnswers: QuestionAnswerRecord[];
  mockExams: Map<string, MockExamRecord & { payload: CompleteMockExamPayload }>;
  study: { focusSessions: Map<string, FocusSessionRecord & { recordedAt: Date }> };
  essays: Map<string, { id: string; userId: string; submittedAt: Date }>;
  studyDays: StudyDayState;
};

type Activity = StudyFact & { userId: string; day: string; questionIds: string[]; focusSeconds: number };

const dayUpTo = (at: number, received: Date) => localDay(new Date(Math.min(at, received.getTime())));

function activityOf(s: Sources): Activity[] {
  const none = { questionIds: [], focusSeconds: 0 };
  return [
    ...s.questionAnswers.map((a) => ({ ...none, kind: 'practice-answer' as const, id: a.id, userId: a.userId, day: localDay(a.answeredAt), questionIds: [a.questionId] })),
    ...[...s.mockExams.values()]
      .filter((m) => m.status === 'completed')
      .map((m) => ({
        ...none,
        kind: 'mock-exam' as const,
        id: m.id,
        userId: m.userId,
        day: dayUpTo(Date.parse(m.payload.finishedAt), m.createdAt),
        questionIds: m.payload.answers.filter((a) => a.selectedOption !== null).map((a) => a.questionId),
      })),
    ...[...s.study.focusSessions.values()].map((f) => ({
      ...none,
      kind: 'focus-session' as const,
      id: f.id,
      userId: f.userId,
      day: dayUpTo(f.startedAt.getTime() + (f.focusSeconds + f.breakSeconds) * 1000, f.recordedAt),
      focusSeconds: f.focusSeconds,
    })),
    ...[...s.essays.values()].map((e) => ({ ...none, kind: 'essay' as const, id: e.id, userId: e.userId, day: localDay(e.submittedAt) })),
  ];
}

export function bindStudyDays(s: Sources, now: () => Date): Pick<Tx, 'studyActivity' | 'studyDays'> {
  return {
    studyActivity: {
      async lock() {},
      async find({ kind, id }) {
        return activityOf(s).find((a) => a.kind === kind && a.id === id) ?? null;
      },
      async days(userId, day) {
        const mine = activityOf(s).filter((a) => a.userId === userId && (day === null || a.day === day));
        return [...new Set(mine.map((a) => a.day))].sort().map((date) => {
          const facts = mine.filter((a) => a.day === date);
          return {
            day: date,
            questions: new Set(facts.flatMap((a) => a.questionIds)).size,
            focusSeconds: facts.reduce((n, a) => n + a.focusSeconds, 0),
            mockExams: facts.filter((a) => a.kind === 'mock-exam').length,
            essays: facts.filter((a) => a.kind === 'essay').length,
          };
        });
      },
      async students(after, limit) {
        return [...new Set(activityOf(s).map((a) => a.userId))].sort().filter((id) => after === null || id > after).slice(0, limit);
      },
    },
    studyDays: {
      async replace(userId, day, rows) {
        for (const [key, row] of s.studyDays) if (row.userId === userId && (day === null || row.day === day)) s.studyDays.delete(key);
        for (const row of rows) s.studyDays.set(`${userId}|${row.day}`, { ...row, userId, asOf: now() });
      },
    },
  };
}

export const studyDayReadStoreOf = (state: () => StudyDayState): StudyDayReadStore => ({
  async all(userId) {
    return [...state().values()].filter((r) => r.userId === userId).sort((a, b) => (a.day < b.day ? -1 : 1));
  },
});
