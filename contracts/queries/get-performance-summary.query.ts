import type { EssayResult } from './essay-result.ts';
import type { ExamPaper, ForeignLanguage } from './get-exam-paper-questions.query.ts';
import type { StudyArea } from './get-study-profile.query.ts';

/** Questões distintas respondidas; `correct` são as que a última resposta acertou. */
export type AccuracyTotals = { answered: number; correct: number };

export type AreaAccuracy = AccuracyTotals & { area: StudyArea };

export type SubjectAccuracy = AreaAccuracy & { subject: string };

export type MockExamScore = Pick<ExamPaper, 'exam' | 'year' | 'stage'> & {
  mockExamId: string;
  foreignLanguage: ForeignLanguage | null;
  correct: number;
  total: number;
  createdAt: string; // ISO 8601 em UTC
};

export type EssayScore = Pick<EssayResult, 'total' | 'criteria'> & {
  essayId: string;
  createdAt: string; // ISO 8601 em UTC
};

export type FocusDay = {
  date: string; // 'AAAA-MM-DD' em America/Sao_Paulo
  focusSeconds: number;
  sessions: number;
};

/** Desempenho do aluno. Só contagens e notas já dadas: não há nota estimada. */
export type PerformanceSummaryView = {
  questions: {
    total: AccuracyTotals; // treino e simulados; questões anuladas e em branco ficam de fora
    byArea: AreaAccuracy[]; // as quatro áreas, inclusive as zeradas
    bySubject: SubjectAccuracy[]; // só questões com matéria; da mais respondida para a menos
    strongestSubject: SubjectAccuracy | null; // null enquanto não há duas matérias com amostra mínima
    weakestSubject: SubjectAccuracy | null;
  };
  mockExams: {
    completed: number;
    recent: MockExamScore[]; // até 10, do mais recente para o mais antigo
  };
  essays: {
    corrected: number; // fora as de texto insuficiente (TOO_SHORT)
    byRubric: { rubricId: EssayResult['rubric']['id']; recent: EssayScore[] }[]; // até 10, da mais recente para a mais antiga
  };
  focus: {
    days: FocusDay[]; // os últimos 7 dias, inclusive hoje, do mais antigo para o mais recente
    last30DaysSeconds: number;
  };
  reviewDueCount: number; // questões da fila de revisão que vencem até hoje
  asOf: string; // ISO 8601 em UTC
};
