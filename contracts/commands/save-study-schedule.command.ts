import type { StudyBlock, Weekday } from '../queries/get-study-schedule.query.ts';

/** Substitui o cronograma inteiro: um bloco que não vier no payload deixa de existir. */
export type SaveStudySchedulePayload = {
  weekdays: Weekday[]; // pode ser vazio; sem repetição
  blocks: StudyBlock[]; // no máximo 100
};
