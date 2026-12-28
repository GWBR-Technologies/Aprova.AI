import type { CompleteMockExamPayload } from '@contracts/commands/complete-mock-exam.command.ts';
import type { FocusMethod } from '@contracts/commands/record-routine-progress.command.ts';
import type { OptionId } from '@contracts/queries/get-exam-paper-questions.query.ts';
import type { MockExamResult, MockExamStatus } from '@contracts/queries/get-mock-exam-result.query.ts';

export type QuestionAnswerRecord = {
  id: string;
  userId: string;
  questionId: string;
  selectedOption: OptionId;
  answerKeyVersion: number;
  answeredAt: Date;
};

export interface QuestionAnswerRepository {
  insert(answer: QuestionAnswerRecord): Promise<void>;
}

export type FocusSessionRecord = {
  id: string;
  userId: string;
  method: FocusMethod;
  startedAt: Date;
  focusSeconds: number;
  breakSeconds: number;
  completed: boolean;
};

export interface RoutineProgressRepository {
  insert(session: FocusSessionRecord & { recordedAt: Date }): Promise<void>;
  find(id: string): Promise<FocusSessionRecord | null>;
}

export type MockExamRecord = {
  id: string;
  userId: string;
  status: MockExamStatus;
  version: number;
  result: MockExamResult | null;
  createdAt: Date;
};

export interface MockExamRepository {
  /** false quando o mockExamId já existe. */
  insert(mockExam: { id: string; userId: string; commandId: string; payload: CompleteMockExamPayload }): Promise<boolean>;
  find(id: string): Promise<MockExamRecord | null>;
  /** Bloqueia o simulado até o fim da transação, para corrigi-lo. */
  lock(id: string): Promise<(MockExamRecord & { payload: CompleteMockExamPayload }) | null>;
  /** Devolve a versão nova do agregado. */
  complete(id: string, result: MockExamResult, at: Date): Promise<number>;
}
