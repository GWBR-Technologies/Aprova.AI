import { render, screen } from '@testing-library/react-native';

import type { EssayResult } from '@contracts/queries/essay-result';

import { excerpt } from './essay-excerpt';
import { EssayResultView } from './EssayResultView';

const transcript = 'Primeira frase do texto de teste. A falta de agua afeta muita gente nas cidades.';
const start = transcript.indexOf('falta de agua');

const result: EssayResult = {
  rubric: { id: 'enem', version: 1 },
  total: 760,
  maxTotal: 1000,
  criteria: [
    { id: 'C1', name: 'Critério um', score: 160, maxScore: 200 },
    { id: 'C2', name: 'Critério dois', score: 200, maxScore: 200 },
    { id: 'C3', name: 'Critério três', score: 120, maxScore: 200 },
    { id: 'C4', name: 'Critério quatro', score: 160, maxScore: 200 },
    { id: 'C5', name: 'Critério cinco', score: 120, maxScore: 200 },
  ],
  strongestCriterionId: 'C2',
  weakestCriterionId: 'C3',
  comments: [{ criterionId: 'C3', start, end: start + 'falta de agua'.length, text: 'Comentário de teste.' }],
  zeroReason: null,
};

describe('EssayResultView', () => {
  it('mostra a nota, os dois avisos, os critérios, o comentário com o trecho e a transcrição', async () => {
    await render(<EssayResultView result={result} transcript={transcript} themeTitle="Tema de teste" />);

    expect(screen.getByLabelText('Nota estimada: 760 de 1000')).toBeOnTheScreen();
    expect(screen.getByText(/critérios do Enem\. Não é a nota oficial da prova\./)).toBeOnTheScreen();
    expect(screen.getByText('A IA pode errar, inclusive ao ler a sua letra. Confira a transcrição.')).toBeOnTheScreen();
    expect(screen.getByLabelText('C1, Critério um: 160 de 200')).toBeOnTheScreen();
    expect(screen.getByText('falta de agua')).toBeOnTheScreen();
    expect(screen.getByText('Comentário de teste.')).toBeOnTheScreen();
    // A transcrição inteira, além do trecho citado no comentário, que aqui a repete por ser curta.
    expect(screen.getByText('Texto lido da sua folha')).toBeOnTheScreen();
    expect(screen.getAllByText(transcript)).toHaveLength(2);
    expect(screen.queryByText(/Nota zero/)).not.toBeOnTheScreen();
  });

  it('com nota zero diz o motivo e não aponta forte nem fraco', async () => {
    const zero: EssayResult = {
      ...result,
      total: 0,
      criteria: result.criteria.map((criterion) => ({ ...criterion, score: 0 })),
      strongestCriterionId: null,
      weakestCriterionId: null,
      comments: [],
      zeroReason: 'TOO_SHORT',
    };
    await render(<EssayResultView result={zero} transcript="Curto." themeTitle={null} />);

    expect(screen.getByText(/Nota zero\. Textos com até 7 linhas/)).toBeOnTheScreen();
    expect(screen.queryByText('Ponto forte')).not.toBeOnTheScreen();
    expect(screen.queryByText('A melhorar')).not.toBeOnTheScreen();
    expect(screen.queryByText('Comentários no texto')).not.toBeOnTheScreen();
  });

  it('sem total definido pela rubrica, mostra só os critérios', async () => {
    await render(<EssayResultView result={{ ...result, total: null, maxTotal: null }} transcript={null} themeTitle={null} />);

    expect(screen.getByText('Notas por critério, abaixo.')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/Nota estimada/)).not.toBeOnTheScreen();
    expect(screen.queryByText('Texto lido da sua folha')).not.toBeOnTheScreen();
  });
});

describe('excerpt', () => {
  it('corta o contexto em palavras inteiras e marca o trecho', () => {
    const text = `${'antes '.repeat(12)}ALVO${' depois'.repeat(12)}`;
    const at = text.indexOf('ALVO');
    const quote = excerpt(text, at, at + 4);

    expect(quote?.mark).toBe('ALVO');
    expect(quote?.before).toMatch(/^…antes /);
    expect(quote?.after).toMatch(/ depois…$/);
  });

  it.each([
    [null, 0, 1],
    ['abc', -1, 2],
    ['abc', 2, 2],
    ['abc', 0, 4],
  ])('não cita posições que não cabem no texto (%s, %i, %i)', (text, from, to) => {
    expect(excerpt(text, from, to)).toBeNull();
  });
});
