/**
 * GET /v1/me/study-streak
 *
 * Um dia conta com 5 questões diferentes respondidas, 15 minutos de foco, um simulado concluído ou uma
 * redação enviada, na data do aparelho em America/Sao_Paulo. Sem conexão, o app aplica a mesma regra ao
 * que fez depois de `asOf`.
 */
export type StudyStreakView = {
  current: number; // dias seguidos que terminam hoje ou ontem: hoje sem estudo ainda não quebra
  longest: number;
  today: {
    questions: number; // diferentes, no treino e em simulados corrigidos
    focusSeconds: number;
    done: boolean; // hoje já conta
  };
  week: { date: string; studied: boolean }[]; // os 7 dias terminados hoje, em 'AAAA-MM-DD'
  asOf: string; // ISO 8601 em UTC
};
