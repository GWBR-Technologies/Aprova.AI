export type FocusMethod = 'pomodoro' | '52-17' | 'flowtime';

/** Um período de foco encerrado; as pausas dele vão somadas. Um comando registra uma sessão. */
export type RecordRoutineProgressPayload = {
  method: FocusMethod;
  startedAt: string; // ISO 8601 com fuso; define o dia da sessão em America/Sao_Paulo
  focusSeconds: number; // tempo focado, sem as pausas; de 1 a 86400
  breakSeconds: number; // tempo com o cronômetro pausado durante o foco, sem o descanso entre ciclos; de 0 a 86400
  completed: boolean; // false quando o aluno interrompeu ou pulou a fase de foco
};
