import { feedbackHref, readFeedbackParams } from './feedback';

const question = { questionId: 'q-1', answerKeyVersion: 2, selectedOption: 'C' as const };

describe('endereço do relato', () => {
  it('leva a questão e a tela de onde o aluno veio, e volta igual', () => {
    const { pathname, params } = feedbackHref('practice', question);

    expect(pathname).toBe('/relatar');
    expect(readFeedbackParams(params)).toEqual({ screen: 'practice', question });
  });

  it('sem alternativa marcada, a questão vai sem ela', () => {
    const { params } = feedbackHref('mock_result', { ...question, selectedOption: null });

    expect(params).not.toHaveProperty('selected');
    expect(readFeedbackParams(params).question?.selectedOption).toBeNull();
  });

  it('parâmetros estranhos viram um relato geral', () => {
    expect(readFeedbackParams(feedbackHref('settings').params)).toEqual({ screen: 'settings', question: null });
    expect(readFeedbackParams({ from: 'x', questionId: 'q-1', version: 'abc' })).toEqual({ screen: 'settings', question: null });
  });
});
