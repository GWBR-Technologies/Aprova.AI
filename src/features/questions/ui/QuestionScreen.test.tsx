import { fireEvent, render, screen } from '@testing-library/react-native';

import { questao } from '@/mocks/questao';

import { QuestionScreen } from './QuestionScreen';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));

const original = { ...questao };

afterEach(() => Object.assign(questao, original));

async function answer() {
  await render(<QuestionScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: /^Alternativa B/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar resposta' }));
}

describe('QuestionScreen', () => {
  it('mostra a matéria e a explicação quando existem', async () => {
    await answer();

    expect(screen.getByText('MATEMÁTICA')).toBeOnTheScreen();
    expect(screen.getByText('Por que a alternativa B está certa')).toBeOnTheScreen();
  });

  it('esconde o que a questão não tem', async () => {
    Object.assign(questao, { materia: null, explicacao: null });
    await answer();

    expect(screen.queryByText('MATEMÁTICA')).not.toBeOnTheScreen();
    expect(screen.queryByText(/Por que a alternativa/)).not.toBeOnTheScreen();
    expect(screen.getByRole('link', { name: /Perguntar ao assistente/ })).toBeOnTheScreen();
  });
});
