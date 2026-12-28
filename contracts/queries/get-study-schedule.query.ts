import type { ExamId } from './get-study-profile.query.ts';

/** 0 é domingo e 6 é sábado, como em `Date.getDay()`. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type StudyBlock = {
  blockId: string; // UUID gerado no app, único dentro do cronograma
  title: string; // de 1 a 120 caracteres
  startTime: string; // 'HH:MM', de 00:00 a 23:59, no horário local do aluno
  durationMinutes: number; // de 1 a 1440
  weekdays: Weekday[]; // pelo menos um, sem repetição
  exam: ExamId;
};

/** Sem cronograma salvo, `weekdays` e `blocks` vêm vazios. */
export type StudyScheduleView = {
  weekdays: Weekday[]; // dias em que o aluno costuma estudar
  blocks: StudyBlock[]; // na ordem em que foram enviados
  asOf: string; // ISO 8601 em UTC
};
