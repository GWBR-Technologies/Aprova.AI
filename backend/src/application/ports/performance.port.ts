import type { EssayResult } from '@contracts/queries/essay-result.ts';
import type { MockExamResult } from '@contracts/queries/get-mock-exam-result.query.ts';
import type { AccuracyTotals, FocusDay } from '@contracts/queries/get-performance-summary.query.ts';
import type { StudyArea } from '@contracts/queries/get-study-profile.query.ts';

type Projected<T> = T & { asOf: Date };

/** `subject` nulo reúne as questões ainda sem matéria. */
export type AccuracyRow = Projected<AccuracyTotals & { area: StudyArea; subject: string | null; reviewDue: number }>;
/** `count` é o total do aluno; `asOf`, o mais recente entre todas, e não só entre as devolvidas. */
export type ScoreRow<Result> = Projected<{ id: string; result: Result; createdAt: Date; count: number }>;

/** Fontes do desempenho no read store; toda leitura é filtrada pelo dono do dado. */
export interface PerformanceReadStore {
  /**
   * Por área e matéria, sem as questões anuladas. `reviewDue` são as que vencem para revisão até `today`
   * e continuam publicadas.
   */
  accuracy(userId: string, today: string): Promise<AccuracyRow[]>;
  /** Os `limit` simulados concluídos mais recentes. */
  mockExams(userId: string, limit: number): Promise<ScoreRow<MockExamResult>[]>;
  /** As `limit` redações corrigidas mais recentes de cada rubrica, sem as de texto insuficiente. */
  essays(userId: string, limit: number): Promise<ScoreRow<EssayResult>[]>;
  /** Dias com foco desde `day`, inclusive. */
  focusSince(userId: string, day: string): Promise<Projected<FocusDay>[]>;
}
