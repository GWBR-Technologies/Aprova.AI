import { describe, expect, it } from 'vitest';

import { assessTranscription } from './transcription.ts';

const assess = (lines: string[], readable = true) => assessTranscription({ readable, lines }, 0.1);

describe('assessTranscription', () => {
  it('mantém os erros, as linhas e os parágrafos do aluno', () => {
    const lines = ['  A educassão é um direito,', 'mais nem todos tem acesso .', '', '  Por isso'];
    expect(assess(lines)).toEqual({ ok: true, text: lines.join('\n') });
  });

  it('recusa a folha que a IA não conseguiu ler', () => {
    expect(assess(['qualquer coisa'], false)).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('recusa a folha sem texto', () => {
    expect(assess([])).toEqual({ ok: false, reason: 'no-text' });
    expect(assess(['', '   '])).toEqual({ ok: false, reason: 'no-text' });
  });

  it('aceita até 10% de palavras ilegíveis e recusa acima disso', () => {
    const nine = Array.from({ length: 9 }, () => 'palavra');
    expect(assess([[...nine, '[ilegível]'].join(' ')])).toMatchObject({ ok: true });
    expect(assess([[...nine, '[ilegível],', '[ilegível]'].join(' ')])).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('não trata texto curto como falha: quem decide é a correção', () => {
    expect(assess(['Fim.'])).toEqual({ ok: true, text: 'Fim.' });
  });
});
