const SAO_PAULO_OFFSET_MS = -3 * 60 * 60_000;

/**
 * Data no fuso America/Sao_Paulo. O Brasil não adota horário de verão desde 2019, então o
 * deslocamento fixo de -3 h evita depender do suporte a `timeZone` do `Intl` no Hermes.
 */
function parts(iso: string): { day: string; month: string; year: number } | null {
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) return null;
  const local = new Date(timestamp + SAO_PAULO_OFFSET_MS);
  return {
    day: String(local.getUTCDate()).padStart(2, '0'),
    month: String(local.getUTCMonth() + 1).padStart(2, '0'),
    year: local.getUTCFullYear(),
  };
}

/** "dd/mm". */
export function formatDayMonth(iso: string): string {
  const date = parts(iso);
  return date ? `${date.day}/${date.month}` : '--/--';
}

/** "dd/mm/aaaa", para datas que podem cair em outro ano. */
export function formatDayMonthYear(iso: string): string {
  const date = parts(iso);
  return date ? `${date.day}/${date.month}/${date.year}` : '--/--/----';
}
