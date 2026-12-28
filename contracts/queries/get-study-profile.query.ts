/** Vestibulares das telas; `outros` cobre os que não têm opção própria. */
export type ExamId = 'enem' | 'fuvest' | 'unicamp' | 'outros';

/** Vestibulares com objetivo de nota, na escala de 0 a 1000 da tela. */
export type ScoreGoalExam = Exclude<ExamId, 'outros'>;

/** Prazo da prova em relação ao momento da resposta; `undecided` é "Ainda não sei". */
export type ExamHorizon = 'up-to-3-months' | '3-to-6-months' | 'over-6-months' | 'undecided';

/** 30: até 30 minutos; 60: cerca de 1 hora; 120: cerca de 2 horas; 180: 3 horas ou mais. */
export type DailyStudyMinutes = 30 | 60 | 120 | 180;

export type StudyArea = 'linguagens' | 'matematica' | 'natureza' | 'humanas';

export type PomodoroSettings = {
  focusMinutes: number; // de 5 a 60
  shortBreakMinutes: number; // de 1 a 30
  longBreakMinutes: number; // de 5 a 45
  sessionsUntilLongBreak: number; // de 2 a 8
  soundEnabled: boolean; // som ao trocar de fase
};

/** `null` é "o aluno ainda não informou"; o servidor não preenche valores padrão. */
export type StudyProfileView = {
  targetExam: ExamId | null;
  examHorizon: ExamHorizon | null;
  examHorizonSetAt: string | null; // ISO 8601 em UTC; quando o aluno respondeu, porque o prazo é relativo a esse dia
  dailyStudyMinutes: DailyStudyMinutes | null;
  hardestArea: StudyArea | null;
  scoreGoals: Record<ScoreGoalExam, number | null>;
  pushEnabled: boolean | null; // preferência do aluno, não a permissão do sistema operacional
  dailyReminderEnabled: boolean | null;
  pomodoro: PomodoroSettings | null;
  asOf: string; // ISO 8601 em UTC
};
