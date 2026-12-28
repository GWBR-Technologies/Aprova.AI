import { render, renderHook, screen } from '@testing-library/react-native';

import { useLargeText } from '@/hooks/use-large-text';

import { AppText } from './AppText';
import { ProgressBar } from './ProgressBar';

const mockDimensions = jest.fn(() => ({ width: 393, height: 852, scale: 3, fontScale: 1 }));

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDimensions(),
}));

describe('texto ampliado', () => {
  it('limita só os números grandes, que não cabem em dobro no anel', async () => {
    await render(
      <>
        <AppText variant="timer">25:00</AppText>
        <AppText variant="display">760</AppText>
        <AppText>Texto corrido</AppText>
      </>,
    );

    expect(screen.getByText('25:00').props.maxFontSizeMultiplier).toBe(1.3);
    expect(screen.getByText('760').props.maxFontSizeMultiplier).toBe(1.3);
    expect(screen.getByText('Texto corrido').props.maxFontSizeMultiplier).toBeUndefined();
  });

  it.each([
    [1, false],
    [1.29, false],
    [1.3, true],
    [2, true],
  ])('com a fonte em %s, empilhar é %s', async (fontScale, expected) => {
    mockDimensions.mockReturnValue({ width: 393, height: 852, scale: 3, fontScale });

    const { result } = await renderHook(() => useLargeText());

    expect(result.current).toBe(expected);
  });
});

describe('barra de progresso', () => {
  it('só recebe o foco do leitor de tela quando tem nome', async () => {
    await render(
      <>
        <ProgressBar value={0.5} label="Questões respondidas" />
        <ProgressBar value={0.5} />
      </>,
    );

    expect(screen.getByRole('progressbar', { name: 'Questões respondidas' })).toBeOnTheScreen();
    // A barra sem nome é só desenho: o leitor de tela não para nela.
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
  });
});
