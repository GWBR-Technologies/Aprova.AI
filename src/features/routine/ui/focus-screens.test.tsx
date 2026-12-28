import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { FocusSettingsProvider } from '@/hooks/use-focus-settings';

import { FlowtimeScreen } from './FlowtimeScreen';
import { FocusMethodsScreen } from './FocusMethodsScreen';
import { LongBlocksScreen } from './LongBlocksScreen';
import { PomodoroConfigScreen } from './PomodoroConfigScreen';
import { PomodoroScreen } from './PomodoroScreen';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));

const show = (ui: ReactElement) => render(<FocusSettingsProvider>{ui}</FocusSettingsProvider>);

const timers: [string, (preview: boolean) => ReactElement][] = [
  ['Pomodoro', (preview) => <PomodoroScreen preview={preview} />],
  ['52/17', (preview) => <LongBlocksScreen preview={preview} />],
  ['Flowtime', (preview) => <FlowtimeScreen preview={preview} />],
];

describe.each(timers)('cronômetro %s', (_name, screenFor) => {
  it('fora da prévia não mostra matéria nem totais e avisa que as sessões não são salvas', async () => {
    await show(screenFor(false));

    expect(screen.getByText('As sessões ainda não são salvas.')).toBeOnTheScreen();
    expect(screen.queryByText(/Estudando:|hoje|maior sessão/)).not.toBeOnTheScreen();
  });

  it('na prévia mostra a matéria e os totais de exemplo', async () => {
    await show(screenFor(true));

    expect(screen.getByText(/Estudando:/)).toBeOnTheScreen();
    expect(screen.getByText('foco hoje')).toBeOnTheScreen();
  });
});

describe('PomodoroConfigScreen', () => {
  it('só oferece o ajuste de som na prévia, porque o som ainda não existe', async () => {
    await show(<PomodoroConfigScreen />);
    expect(screen.queryByText('Som ao trocar de fase')).not.toBeOnTheScreen();
    expect(screen.getByText('Os ajustes valem até o app ser fechado.')).toBeOnTheScreen();

    await show(<PomodoroConfigScreen preview />);
    expect(screen.getByText('Som ao trocar de fase')).toBeOnTheScreen();
  });
});

describe('FocusMethodsScreen', () => {
  it('fora da prévia não afirma nada sobre o uso do aluno', async () => {
    await show(<FocusMethodsScreen />);

    expect(screen.queryByText(/Você respondeu|SEU RITMO ATUAL/)).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Flowtime: sem tempo fixo' })).toBeOnTheScreen();
  });
});
