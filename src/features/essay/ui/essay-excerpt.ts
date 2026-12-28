// Quantos caracteres em volta do trecho comentado dão contexto sem repetir o parágrafo.
const CONTEXT = 40;

/**
 * Trecho comentado da transcrição, entre `start` (inclusivo) e `end` (exclusivo), com um pouco do
 * entorno cortado em palavras inteiras; `null` quando as posições não cabem no texto.
 */
export function excerpt(transcript: string | null, start: number, end: number) {
  if (transcript === null || start < 0 || end <= start || end > transcript.length) return null;

  let from = Math.max(0, start - CONTEXT);
  if (from > 0) {
    const space = transcript.indexOf(' ', from);
    if (space >= 0 && space < start) from = space + 1;
  }
  let to = Math.min(transcript.length, end + CONTEXT);
  if (to < transcript.length) {
    const space = transcript.lastIndexOf(' ', to);
    if (space >= end) to = space;
  }

  return {
    before: `${from > 0 ? '…' : ''}${transcript.slice(from, start)}`,
    mark: transcript.slice(start, end),
    after: `${transcript.slice(end, to)}${to < transcript.length ? '…' : ''}`,
  };
}
