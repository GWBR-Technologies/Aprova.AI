/** Marca que a transcrição usa no lugar de uma palavra que não dá para ler. */
export const ILLEGIBLE = '[ilegível]';

export type TranscriptionVerdict = { ok: true; text: string } | { ok: false; reason: 'unreadable' | 'no-text' };

/**
 * Decide se a transcrição serve para a correção. O texto segue como veio, uma linha por linha
 * manuscrita: a correção depende dos erros do aluno, então nada é ajustado aqui.
 */
export function assessTranscription(
  transcription: { readable: boolean; lines: string[] },
  maxIllegibleRatio: number,
): TranscriptionVerdict {
  if (!transcription.readable) return { ok: false, reason: 'unreadable' };
  const text = transcription.lines.join('\n');
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return { ok: false, reason: 'no-text' };
  const illegible = words.filter((word) => word.includes(ILLEGIBLE)).length;
  if (illegible / words.length > maxIllegibleRatio) return { ok: false, reason: 'unreadable' };
  return { ok: true, text };
}
