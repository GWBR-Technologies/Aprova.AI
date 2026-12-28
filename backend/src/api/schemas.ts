import { z } from 'zod';

/**
 * Instante ISO 8601 que o Postgres guarda. O ano é conferido em UTC, porque o fuso pode levar um valor
 * bem formado para fora do intervalo.
 */
export const instantSchema = z.iso.datetime({ offset: true }).refine((value) => {
  const year = new Date(value).getUTCFullYear();
  return year >= 1 && year <= 9999;
});

/** Cursor de página: um prefixo e, no fim, um UUID. O formato sozinho aceitaria 36 traços. */
export const cursorSchema = (prefix: RegExp) =>
  z.string().refine((value) => prefix.test(value.slice(0, -36)) && z.uuid().safeParse(value.slice(-36)).success);
