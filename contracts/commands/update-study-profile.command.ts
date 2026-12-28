import type {
  DailyStudyMinutes,
  ExamHorizon,
  ExamId,
  PomodoroSettings,
  ScoreGoalExam,
  StudyArea,
} from '../queries/get-study-profile.query.ts';

/**
 * Atualização parcial: campo ausente mantém o valor guardado, e pelo menos um é obrigatório. Em
 * `scoreGoals` só mudam os vestibulares enviados; `pomodoro` é substituído por inteiro.
 */
export type UpdateStudyProfilePayload = {
  targetExam?: ExamId;
  examHorizon?: ExamHorizon;
  dailyStudyMinutes?: DailyStudyMinutes;
  hardestArea?: StudyArea;
  scoreGoals?: Partial<Record<ScoreGoalExam, number>>; // inteiros de 0 a 1000
  pushEnabled?: boolean;
  dailyReminderEnabled?: boolean;
  pomodoro?: PomodoroSettings;
};
