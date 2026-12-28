import type { StudyDay } from '../../domain/study/study-streak.ts';

/** O que conta para um dia de estudo. O simulado só conta depois de corrigido. */
export type StudyFact = { kind: 'practice-answer' | 'mock-exam' | 'focus-session' | 'essay'; id: string };

/** Leitura do write store. O dia é o do aparelho, em America/Sao_Paulo, e nunca depois do recebimento. */
export interface StudyActivity {
  /** Impede que dois eventos do mesmo aluno refaçam os dias ao mesmo tempo, até o fim da transação. */
  lock(userId: string): Promise<void>;
  find(fact: StudyFact): Promise<{ userId: string; day: string } | null>;
  /** Totais do dia pedido, ou de todos os dias com atividade, do mais antigo para o mais novo. */
  days(userId: string, day: string | null): Promise<StudyDay[]>;
  /** Alunos com alguma atividade, em ordem de id. */
  students(after: string | null, limit: number): Promise<string[]>;
}

export interface StudyDayWriter {
  /** Troca o dia pedido, ou todos os do aluno; o que não estiver em `rows` é apagado. */
  replace(userId: string, day: string | null, rows: StudyDay[]): Promise<void>;
}

export interface StudyDayReadStore {
  /** Todos os dias com atividade do aluno, do mais antigo para o mais novo. */
  all(userId: string): Promise<(StudyDay & { asOf: Date })[]>;
}
